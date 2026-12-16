/**
 * What a terminal nobody can see does with the program's bytes: it keeps them, and writes nothing.
 *
 * Writing to xterm is two costs: the parser walks every byte into the buffer, and the renderer redraws
 * the rows that changed on the next frame. Neither is worth paying for a view nobody can see: a session
 * behind another one, a page the host keeps hidden on a kehikko the person left or in a folded container
 * (the host hides those with opacity, so xterm sees a box of full size and keeps drawing), a container
 * scrolled off the canvas, or a window that is not on screen. With seven agents running, that was the
 * page's whole CPU (66%) and a quarter of WindowServer's, drawing terminals into frames at opacity 0.
 *
 * So a view that is not painting HOLDS what arrives, in order, and writes it all at once when it is shown
 * again: nothing is lost, and the screen it shows is the one it would have shown. Held is bounded: past
 * `HELD_MAX_BYTES` it is written anyway, in one write (one parse and one redraw, not one per frame of the
 * program's spinner), so a view hidden for a day holds a megabyte, never the day.
 *
 * Pure, so the rule is tested without an emulator: `write` is the emulator's.
 */
/** Past this, what is held is written even though nobody is looking: memory stays bounded, and no byte is dropped. */
export declare const HELD_MAX_BYTES: number;
/**
 * Past this, catching up may take the parser more than one frame (xterm parses in slices of about 12 ms and
 * yields), and the frames between would show the screen moving through what was missed. The view is then
 * kept out of sight until the write is done (`concealed` in `HeldOutput`). Under it, it lands in one frame.
 */
export declare const CATCH_UP_IN_ONE_FRAME_BYTES: number;
export interface HeldOutput {
    /** The program's bytes, as they arrive: written now when painting and nothing is held, held otherwise. */
    take(bytes: Uint8Array): void;
    /**
     * Whether the view paints. Turned on, what is held is written at once, in one write; `concealed` is told
     * true before a catch-up too large for one frame and false once it is parsed.
     */
    paint(on: boolean): void;
    /**
     * Let go of what is held, unwritten: the screen it belonged to is gone (the view attached again, and the
     * server sends the screen as it stands).
     */
    forget(): void;
    /** Bytes held now. */
    readonly held: number;
}
export declare function heldOutput(write: (bytes: Uint8Array, parsed: () => void) => void, options?: {
    painting?: boolean;
    max?: number;
    oneFrame?: number;
    concealed?: (hidden: boolean) => void;
}): HeldOutput;
