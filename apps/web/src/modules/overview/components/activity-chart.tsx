"use client";

import type { OverviewStatsDTO } from "@hotfix/shared";
import { format, parseISO } from "date-fns";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

const config = {
  events: { label: "Events", color: "var(--chart-4)" },
  fixes: { label: "PRs opened", color: "var(--chart-1)" },
} satisfies ChartConfig;

export function ActivityChart({ series }: { series: OverviewStatsDTO["series"] }) {
  return (
    <ChartContainer config={config} className="aspect-auto h-[240px] w-full">
      <BarChart data={series} margin={{ left: -18, right: 8, top: 8 }} barGap={2}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={24}
          tickFormatter={(d: string) => format(parseISO(d), "MMM d")}
          className="font-mono text-[10px]"
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          allowDecimals={false}
          width={44}
          className="font-mono text-[10px]"
        />
        <ChartTooltip
          cursor={{ fill: "var(--muted)" }}
          content={
            <ChartTooltipContent
              labelFormatter={(d) => format(parseISO(String(d)), "EEE, MMM d")}
            />
          }
        />
        <Bar dataKey="events" fill="var(--color-events)" fillOpacity={0.75} maxBarSize={14} />
        <Bar dataKey="fixes" fill="var(--color-fixes)" maxBarSize={14} />
      </BarChart>
    </ChartContainer>
  );
}
