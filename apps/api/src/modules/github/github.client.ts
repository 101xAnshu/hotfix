import { Octokit } from "@octokit/rest";

export interface CommitSummary {
  sha: string;
  message: string;
  author: string | null;
  date: string | null;
}

export interface CommitDetail extends CommitSummary {
  files: { filename: string; status: string; patch?: string }[];
}

/** Thin, typed wrapper around the GitHub REST API calls Hotfix needs. */
export class GithubClient {
  private readonly octokit: Octokit;
  private treeCache = new Map<string, string[]>();

  constructor(token: string) {
    this.octokit = new Octokit({ auth: token, userAgent: "hotfix-oss" });
  }

  async getLogin(): Promise<string> {
    const { data } = await this.octokit.users.getAuthenticated();
    return data.login;
  }

  async getRepo(owner: string, repo: string) {
    const { data } = await this.octokit.repos.get({ owner, repo });
    return {
      defaultBranch: data.default_branch,
      private: data.private,
      canPush: !!data.permissions?.push,
      htmlUrl: data.html_url,
    };
  }

  async getBranchSha(owner: string, repo: string, branch: string): Promise<string> {
    const { data } = await this.octokit.git.getRef({ owner, repo, ref: `heads/${branch}` });
    return data.object.sha;
  }

  /** All blob paths at a ref (recursive tree). */
  async listFiles(owner: string, repo: string, ref: string): Promise<string[]> {
    const key = `${owner}/${repo}@${ref}`;
    const cached = this.treeCache.get(key);
    if (cached) return cached;
    const { data } = await this.octokit.git.getTree({
      owner,
      repo,
      tree_sha: ref,
      recursive: "true",
    });
    const paths = data.tree.filter((t) => t.type === "blob" && t.path).map((t) => t.path!);
    this.treeCache.set(key, paths);
    return paths;
  }

  /** File contents as UTF-8, or null when missing / binary / too large. */
  async getFile(owner: string, repo: string, path: string, ref: string): Promise<string | null> {
    try {
      const { data } = await this.octokit.repos.getContent({ owner, repo, path, ref });
      if (Array.isArray(data) || data.type !== "file") return null;
      if ("content" in data && data.content && data.encoding === "base64") {
        const text = Buffer.from(data.content, "base64").toString("utf8");
        return text.includes("\u0000") ? null : text;
      }
      // Files over 1MB come back without content; fetch the raw blob.
      const blob = await this.octokit.git.getBlob({ owner, repo, file_sha: data.sha });
      const text = Buffer.from(blob.data.content, "base64").toString("utf8");
      return text.includes("\u0000") ? null : text;
    } catch (err) {
      if ((err as { status?: number }).status === 404) return null;
      throw err;
    }
  }

  async listCommits(
    owner: string,
    repo: string,
    opts: { sha: string; path?: string; perPage?: number },
  ) {
    const { data } = await this.octokit.repos.listCommits({
      owner,
      repo,
      sha: opts.sha,
      path: opts.path,
      per_page: opts.perPage ?? 10,
    });
    return data.map(
      (c): CommitSummary => ({
        sha: c.sha,
        message: c.commit.message.split("\n")[0] ?? "",
        author: c.commit.author?.name ?? c.author?.login ?? null,
        date: c.commit.author?.date ?? null,
      }),
    );
  }

  async getCommit(owner: string, repo: string, sha: string): Promise<CommitDetail> {
    const { data } = await this.octokit.repos.getCommit({ owner, repo, ref: sha });
    return {
      sha: data.sha,
      message: data.commit.message,
      author: data.commit.author?.name ?? null,
      date: data.commit.author?.date ?? null,
      files: (data.files ?? []).map((f) => ({
        filename: f.filename,
        status: f.status,
        patch: f.patch,
      })),
    };
  }

  /** Create `branch` from `baseSha` with a single commit containing `files`. Returns the commit sha. */
  async commitFiles(opts: {
    owner: string;
    repo: string;
    baseSha: string;
    branch: string;
    message: string;
    files: { path: string; content: string }[];
  }): Promise<string> {
    const { owner, repo } = opts;
    const baseCommit = await this.octokit.git.getCommit({ owner, repo, commit_sha: opts.baseSha });
    const tree = await this.octokit.git.createTree({
      owner,
      repo,
      base_tree: baseCommit.data.tree.sha,
      tree: opts.files.map((f) => ({
        path: f.path,
        mode: "100644" as const,
        type: "blob" as const,
        content: f.content,
      })),
    });
    const commit = await this.octokit.git.createCommit({
      owner,
      repo,
      message: opts.message,
      tree: tree.data.sha,
      parents: [opts.baseSha],
    });
    try {
      await this.octokit.git.createRef({
        owner,
        repo,
        ref: `refs/heads/${opts.branch}`,
        sha: commit.data.sha,
      });
    } catch (err) {
      // Branch exists from a previous attempt — move it.
      if ((err as { status?: number }).status !== 422) throw err;
      await this.octokit.git.updateRef({
        owner,
        repo,
        ref: `heads/${opts.branch}`,
        sha: commit.data.sha,
        force: true,
      });
    }
    return commit.data.sha;
  }

  async openPullRequest(opts: {
    owner: string;
    repo: string;
    head: string;
    base: string;
    title: string;
    body: string;
    draft?: boolean;
  }) {
    const { data } = await this.octokit.pulls.create({
      owner: opts.owner,
      repo: opts.repo,
      head: opts.head,
      base: opts.base,
      title: opts.title,
      body: opts.body,
      draft: opts.draft,
    });
    try {
      await this.octokit.issues.addLabels({
        owner: opts.owner,
        repo: opts.repo,
        issue_number: data.number,
        labels: ["hotfix"],
      });
    } catch {
      // Labels are best effort (token may lack issues:write).
    }
    return { number: data.number, url: data.html_url };
  }

  async getPullRequest(owner: string, repo: string, number: number) {
    const { data } = await this.octokit.pulls.get({ owner, repo, pull_number: number });
    return {
      state: data.state,
      merged: data.merged,
      draft: !!data.draft,
      mergeable: data.mergeable,
      headSha: data.head.sha,
    };
  }

  async markReadyForReview(owner: string, repo: string, number: number) {
    // Draft → ready requires GraphQL.
    const { data } = await this.octokit.pulls.get({ owner, repo, pull_number: number });
    await this.octokit.graphql(
      `mutation($id: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $id }) { clientMutationId } }`,
      { id: data.node_id },
    );
  }

  async mergePullRequest(owner: string, repo: string, number: number, title: string) {
    const { data } = await this.octokit.pulls.merge({
      owner,
      repo,
      pull_number: number,
      merge_method: "squash",
      commit_title: title,
    });
    return { sha: data.sha, merged: data.merged };
  }

  async closePullRequest(owner: string, repo: string, number: number) {
    await this.octokit.pulls.update({ owner, repo, pull_number: number, state: "closed" });
  }

  async deleteBranch(owner: string, repo: string, branch: string) {
    try {
      await this.octokit.git.deleteRef({ owner, repo, ref: `heads/${branch}` });
    } catch {
      // Already gone (auto-delete on merge).
    }
  }
}
