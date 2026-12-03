import { Service } from '@angular/core';

/**
 * The browser side of the voice console: spoken answers with the Web Speech synthesis and audio capture with MediaRecorder. Kept apart from the
 * components so they can be tested without a microphone. Every method degrades quietly when the browser lacks the API: the console then offers the
 * text input only.
 */
@Service()
export class VoiceSpeechService {
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];

  canSpeak(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  }

  canRecord(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
  }

  /** Reads a text aloud in the language tag of the locale (it-CH, de-CH, fr-CH, en-US). */
  speak(text: string, languageTag: string): void {
    if (!this.canSpeak() || text.trim() === '') {
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = languageTag;
    window.speechSynthesis.speak(utterance);
  }

  cancelSpeech(): void {
    if (this.canSpeak()) {
      window.speechSynthesis.cancel();
    }
  }

  async startRecording(): Promise<void> {
    if (!this.canRecord()) {
      throw new Error('recording_not_supported');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.chunks = [];
    this.recorder = new MediaRecorder(this.stream);
    this.recorder.ondataavailable = (event: BlobEvent): void => {
      if (event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };
    this.recorder.start();
  }

  /** Stops the capture, releases the microphone and returns the recorded clip. */
  stopRecording(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const recorder = this.recorder;
      if (recorder === null) {
        reject(new Error('not_recording'));
        return;
      }
      recorder.onstop = (): void => {
        const blob = new Blob(this.chunks, { type: recorder.mimeType || 'audio/webm' });
        this.release();
        resolve(blob);
      };
      recorder.stop();
    });
  }

  release(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.recorder = null;
    this.chunks = [];
  }
}
