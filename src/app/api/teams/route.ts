import { NextResponse } from "next/server";
import { buildCsv } from "@/lib/csv";
import { getRepository } from "@/lib/data";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const format = searchParams.get("format") || "json";

    const repo = getRepository();
    const teams = await repo.listTeams();

    if (format === "csv") {
      const csv = buildCsv(
        [
          "Team Code",
          "Team Name",
          "Track",
          "Members",
          "Approved Members",
          "Pending Members",
          "Min Capacity",
          "Max Capacity",
          "Status",
          "Team Leader",
          "Leader Email",
          "Preferred Requests",
        ],
        teams.map((t) => [
          t.code,
          t.name,
          t.track,
          t.memberCount,
          t.approvedMemberCount,
          t.pendingMemberCount,
          t.minCapacity,
          t.maxCapacity,
          t.capacityStatus,
          t.leaderName || "",
          t.leaderEmail || "",
          t.preferredRequestCount,
        ])
      );

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition":
            'attachment; filename="cfi-cohort3-40-teams.csv"',
        },
      });
    }

    return NextResponse.json({ teams });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load teams." },
      { status: 500 }
    );
  }
}
