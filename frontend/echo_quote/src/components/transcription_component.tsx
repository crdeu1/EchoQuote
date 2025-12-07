import React, { useState, useRef, useEffect } from 'react';
import { Mic, MicOff, Trash2 } from 'lucide-react';
import '../styles/transcription.css';

type TranscriptItem = {
  text: string;
  ts: number;
};

export default function TranscriptionComponent() {
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [transcripts, setTranscripts] = useState<TranscriptItem[]>([]);
  const [status, setStatus] = useState<string>('idle');
  const [error, setError] = useState<string | null>(null);
  const [backendStatus, setBackendStatus] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);

  useEffect(() => {
    return () => {
      stopRecording();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startRecording = async () => {
    try {
      setError(null);
      setStatus('connecting');

      const ws = new WebSocket('ws://localhost:8000/ws/transcribe/');
      wsRef.current = ws;

      ws.onopen = async () => {
        console.log('✅ WebSocket connected');
        setStatus('connected');

        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              channelCount: 1,
              sampleRate: 24000,
              echoCancellation: true,
              noiseSuppression: true,
            },
          });
          streamRef.current = stream;

          const AC =
            (window as any).AudioContext || (window as any).webkitAudioContext;
          const audioContext = new AC({ sampleRate: 24000 });
          audioContextRef.current = audioContext;

          const source = audioContext.createMediaStreamSource(stream);
          const processor = audioContext.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          processor.onaudioprocess = (e: AudioProcessingEvent) => {
            if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN)
              return;

            const inputData = e.inputBuffer.getChannelData(0);
            const pcmData = new Int16Array(inputData.length);

            for (let i = 0; i < inputData.length; i++) {
              const s = Math.max(-1, Math.min(1, inputData[i]));
              pcmData[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
            }

            const uint8 = new Uint8Array(pcmData.buffer);
            let binary = '';
            for (let i = 0; i < uint8.length; i++) {
              binary += String.fromCharCode(uint8[i]);
            }
            const base64Audio = btoa(binary);

            wsRef.current.send(
              JSON.stringify({
                type: 'input_audio_buffer.append',
                audio: base64Audio,
              }),
            );
          };

          source.connect(processor);
          processor.connect(audioContext.destination);

          setIsRecording(true);
          setStatus('recording');
          console.log('🎤 Recording started');
        } catch (err) {
          console.error('Microphone error:', err);
          setError('Failed to access microphone. Please grant permission.');
          setStatus('error');
          ws.close();
        }
      };

      ws.onmessage = (event: MessageEvent) => {
        try {
          const message =
            typeof event.data === 'string'
              ? JSON.parse(event.data)
              : event.data;
          const msgType = message?.type;

          console.log('📨 Received:', msgType, message);

          if (msgType === 'conversation.item.input_audio_transcription.completed') {
            const transcript = message.transcript ?? message.text ?? '';
            if (transcript) {
              setTranscripts((prev) => [
                ...prev,
                { text: String(transcript), ts: Date.now() },
              ]);
            }
          } else if (msgType === 'input_audio_buffer.speech_started') {
            setStatus('speaking');
          } else if (msgType === 'input_audio_buffer.speech_stopped') {
            setStatus('recording');
          } else if (msgType === 'error') {
            console.error('API Error:', message);
            setError(String(message?.message ?? 'An error occurred'));
            setStatus('error');
          }
        } catch (err: any) {
          console.error('Message parse error:', err);
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        setError('WebSocket connection error');
        setStatus('error');
      };

      ws.onclose = () => {
        console.log('🔌 WebSocket closed');
        stopRecording();
      };
    } catch (err) {
      console.error('Start recording error:', err);
      setError('Failed to start recording');
      setStatus('error');
    }
  };

  const stopRecording = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }

    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    setIsRecording(false);
    setStatus('idle');
    console.log('⏹️ Recording stopped');
  };

  const clearTranscripts = () => {
    setTranscripts([]);
  };

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const getStatusLabel = () => {
    switch (status) {
      case 'connecting':
        return 'Connecting…';
      case 'connected':
        return 'Connected';
      case 'recording':
        return 'Listening…';
      case 'speaking':
        return 'Speech detected';
      case 'error':
        return 'Error';
      default:
        return 'Ready';
    }
  };

  const getStatusClass = () => {
    switch (status) {
      case 'connecting':
        return 'status-badge status-badge--warning';
      case 'connected':
        return 'status-badge status-badge--info';
      case 'recording':
        return 'status-badge status-badge--success';
      case 'speaking':
        return 'status-badge status-badge--accent';
      case 'error':
        return 'status-badge status-badge--error';
      default:
        return 'status-badge';
    }
  };

  return (
    <div className="transcription-page">
      <div className="transcription-container">
        <header className="transcription-header">
          <div>
            <h1 className="transcription-title">Real-time Audio Transcription</h1>
            <p className="transcription-subtitle">
              Stream audio from your Zoom meeting and see a live transcript.
            </p>
          </div>
          <div className={getStatusClass()}>{getStatusLabel()}</div>
        </header>

        {error && (
          <div className="alert alert--error">
            <span className="alert-icon">⚠️</span>
            <span>{error}</span>
          </div>
        )}

        <section className="controls-row">
          <button
            type="button"
            onClick={isRecording ? stopRecording : startRecording}
            disabled={status === 'connecting'}
            className={`btn btn--primary ${
              status === 'connecting' ? 'btn--disabled' : ''
            }`}
          >
            {isRecording ? (
              <>
                <MicOff size={18} />
                <span>Stop Recording</span>
              </>
            ) : (
              <>
                <Mic size={18} />
                <span>Start Recording</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={async () => {
              setBackendStatus('checking');
              try {
                const res = await fetch('http://localhost:8000/health');
                const data = await res.json();
                setBackendStatus(JSON.stringify(data));
              } catch (err: any) {
                setBackendStatus(`error: ${err.message || String(err)}`);
              }
            }}
            className="btn btn--ghost"
          >
            Test Backend
          </button>

          {transcripts.length > 0 && (
            <button
              type="button"
              onClick={clearTranscripts}
              className="btn btn--outline"
            >
              <Trash2 size={16} />
              <span>Clear</span>
            </button>
          )}
        </section>

        <section className="backend-status-row">
          <span className="backend-status-label">Backend:</span>
          <span className="backend-status-value">
            {backendStatus === null
              ? 'Not checked'
              : backendStatus === 'checking'
              ? 'Checking…'
              : backendStatus}
          </span>
        </section>

        <section className="transcript-panel">
          <div className="transcript-panel-header">
            <h3 className="transcript-panel-title">Transcripts</h3>
            <span className="transcript-meta">
              {transcripts.length === 0
                ? 'No segments yet'
                : `${transcripts.length} segment${
                    transcripts.length > 1 ? 's' : ''
                  }`}
            </span>
          </div>

          <div className="transcript-list">
            {transcripts.length === 0 ? (
              <p className="transcript-empty">
                {isRecording
                  ? 'Start speaking (or play your Zoom audio) to see transcriptions appear here…'
                  : 'Click “Start Recording” to begin transcription.'}
              </p>
            ) : (
              transcripts.map((item, index) => (
                <article key={index} className="transcript-card">
                  <p className="transcript-text">{item.text}</p>
                  <span className="transcript-timestamp">
                    {formatTime(item.ts)}
                  </span>
                </article>
              ))
            )}
          </div>
        </section>

        <footer className="transcription-footer">
          <p>
            💡 <strong>Tip:</strong> Make sure your browser microphone is set to
            your virtual audio cable so it hears the Zoom meeting audio.
          </p>
          <p>
            🔧 <strong>Debug:</strong> Open DevTools (F12) and check the console
            for WebSocket and audio logs.
          </p>
        </footer>
      </div>
    </div>
  );
}
