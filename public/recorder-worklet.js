/**
 * HumTune recorder AudioWorklet.
 * Streams every rendered input frame to the main thread; the main thread
 * accumulates Float32 chunks and computes the level meter.
 * Kept dependency-free plain JS because AudioWorklet modules load unbundled.
 */
class HumtuneRecorderProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.silenceTail = 0;
  }

  process(inputs, outputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      // postMessage copies the data (no transfer), safe for reuse of buffers.
      this.port.postMessage({ type: "samples", chunk: input[0] });
    } else {
      this.silenceTail++;
      if (this.silenceTail > 128) {
        this.silenceTail = 0;
        this.port.postMessage({ type: "stall" });
      }
    }
    return true;
  }
}

registerProcessor("humtune-recorder", HumtuneRecorderProcessor);
