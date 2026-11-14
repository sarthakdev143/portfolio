import Image from "next/image";
import { HostFacesPrefetch } from "@/components/host/HostBubble";
import { POSE_SIZE, poseSrc } from "@/components/host/model";
import { CHECKIN_FACES, CHECKIN_POSES } from "./conversation";

/** The check-in host's rendered width (globals.css, `.checkin-body` --host-h × 0.454). */
export const CHECKIN_HOST_SIZES = "(max-width: 1023px) 70px, 190px";

/**
 * Fetches every pose and expression the check-in can show, at the sizes it shows them
 * (so the same files), before it needs them: a pose swap or a new face never blanks.
 * Small and image-only, so the opening can mount it ahead of the check-in's own code.
 */
export default function CheckInPrefetch() {
    return (
        <span hidden>
            {CHECKIN_POSES.map((p) => (
                <Image
                    key={p}
                    src={poseSrc(p)}
                    alt=""
                    width={POSE_SIZE[p].width}
                    height={POSE_SIZE[p].height}
                    sizes={CHECKIN_HOST_SIZES}
                    loading="eager"
                />
            ))}
            <HostFacesPrefetch faces={CHECKIN_FACES} />
        </span>
    );
}
