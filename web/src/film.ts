const KINDS = [
  ['video/mp4;codecs=avc1.640033', 'mp4'],
  ['video/mp4', 'mp4'],
  ['video/webm;codecs=vp9', 'webm'],
  ['video/webm', 'webm'],
] as const;

export const canFilm =
  typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function';

/** Records the scene, without the controls, and hands back a video file. */
export class Film {
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private keep = true;

  get rolling(): boolean {
    return this.recorder !== null;
  }

  start(canvas: HTMLCanvasElement, done: (file: Blob | null, extension: string) => void): void {
    const [type, extension] = KINDS.find(([kind]) => MediaRecorder.isTypeSupported(kind)) ?? KINDS[3];
    this.stream = canvas.captureStream(60);
    const recorder = new MediaRecorder(this.stream, { mimeType: type, videoBitsPerSecond: 16_000_000 });
    const parts: Blob[] = [];
    this.keep = true;
    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size) parts.push(event.data);
    });
    recorder.addEventListener('stop', () => {
      this.stream?.getTracks().forEach((track) => track.stop());
      this.recorder = this.stream = null;
      done(this.keep && parts.length ? new Blob(parts, { type }) : null, extension);
    });
    recorder.start(500);
    this.recorder = recorder;
  }

  /** Hold the recording while the tab is hidden, when nothing is being drawn. */
  pause(on: boolean): void {
    if (on && this.recorder?.state === 'recording') this.recorder.pause();
    else if (!on && this.recorder?.state === 'paused') this.recorder.resume();
  }

  stop(keep: boolean): void {
    this.keep = keep;
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
  }
}
