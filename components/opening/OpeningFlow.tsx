"use client";

import { useCallback, useState } from "react";
import Opening from "./Opening";

// The opening, and what follows it. A client island so the page itself stays a server
// component (it can't hand a function to <Opening>). Task 7 docks the check-in here
// once the opening is done: `openingDone && !admitted`.

export default function OpeningFlow() {
    const [, setOpeningDone] = useState(false);
    const onDone = useCallback(() => setOpeningDone(true), []);

    return <Opening onDone={onDone} />;
}
