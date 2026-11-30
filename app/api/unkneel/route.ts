// GET /api/unkneel: whether Unkneel's game server is up right now (lib/unkneel.ts), for the
// status beside "Play it". Vercel's CDN keeps each answer for a minute, so however many
// people look, the game is asked at most about once a minute.
import { checkUnkneel } from "@/lib/unkneel";

export async function GET() {
    const state = await checkUnkneel();
    return Response.json(
        { state },
        {
            headers: {
                // A failed check is kept only briefly: the next visitor asks again soon.
                "Cache-Control": state === "unknown" ? "public, max-age=0, s-maxage=10" : "public, max-age=30, s-maxage=60, stale-while-revalidate=300",
            },
        },
    );
}
