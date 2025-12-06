import React, { useState, useRef, useEffect } from 'react';
import { Mic, MicOff, Trash2 } from 'lucide-react';
import './transcription_component.css';

export default function TranscriptionComponent() {
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [transcripts, setTranscripts] = useState<{ text: string; ts: number }[]>([]);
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
            } 
          });
          streamRef.current = stream;
          
          // Use cross-browser AudioContext
          const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
          const audioContext = new AC({ sampleRate: 24000 });
          audioContextRef.current = audioContext;

          const source = audioContext.createMediaStreamSource(stream);
          const processor = audioContext.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          processor.onaudioprocess = (e: AudioProcessingEvent) => {
            if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

            const inputData = e.inputBuffer.getChannelData(0);
            const pcmData = new Int16Array(inputData.length);

            for (let i = 0; i < inputData.length; i++) {
              const s = Math.max(-1, Math.min(1, inputData[i]));
              pcmData[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
            }

            // Convert Int16Array buffer to base64 safely
            const uint8 = new Uint8Array(pcmData.buffer);
            let binary = '';
            for (let i = 0; i < uint8.length; i++) binary += String.fromCharCode(uint8[i]);
            const base64Audio = btoa(binary);

            wsRef.current.send(JSON.stringify({
              type: 'input_audio_buffer.append',
              audio: base64Audio,
            }));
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
          const message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          const msgType = message?.type;

          console.log('📨 Received:', msgType, message);

          if (msgType === 'conversation.item.input_audio_transcription.completed') {
            const transcript = message.transcript ?? message.text ?? '';
            if (transcript) setTranscripts(prev => [...prev, { text: String(transcript), ts: Date.now() }]);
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
      streamRef.current.getTracks().forEach(track => track.stop());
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
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const getStatusColor = () => {
    switch (status) {
      case 'connecting': return 'text-yellow-600';
      case 'connected': return 'text-blue-600';
      case 'recording': return 'text-green-600';
      case 'speaking': return 'text-purple-600';
      case 'error': return 'text-red-600';
      default: return 'text-gray-600';
    }
  };

  const getStatusText = () => {
    switch (status) {
      case 'connecting': return 'Connecting...';
      case 'connected': return 'Connected';
      case 'recording': return 'Listening...';
      case 'speaking': return 'Speech detected!';
      case 'error': return 'Error';
      default: return 'Ready';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-8">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-2xl shadow-xl p-8">
          <h1 className="text-4xl font-bold text-gray-800 mb-2">
            Real-time Audio Transcription
          </h1>
          <p className="text-gray-600 mb-8">
            Powered by OpenAI Realtime API
          </p>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
              <p className="text-red-800">⚠️ {error}</p>
            </div>
          )}

          <div className="flex items-center gap-4 mb-8">
            <button
              onClick={isRecording ? stopRecording : startRecording}
              disabled={status === 'connecting'}
              className={`flex items-center gap-2 px-6 py-3 rounded-lg font-semibold transition-all ${
                isRecording
                  ? 'bg-red-500 hover:bg-red-600 text-white'
                  : 'bg-blue-500 hover:bg-blue-600 text-white disabled:bg-gray-300 disabled:cursor-not-allowed'
              }`}
            >
              {isRecording ? (
                <>
                  <MicOff size={20} />
                  Stop Recording
                </>
              ) : (
                <>
                  <Mic size={20} />
                  Start Recording
                </>
              )}
            </button>

            <button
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
              className="px-4 py-3 rounded-lg border bg-white hover:bg-gray-50 transition-all"
            >
              Test Backend
            </button>

            {transcripts.length > 0 && (
              <button
                onClick={clearTranscripts}
                className="flex items-center gap-2 px-4 py-3 rounded-lg border-2 border-gray-300 hover:border-gray-400 hover:bg-gray-50 transition-all"
              >
                <Trash2 size={18} />
                Clear
              </button>
            )}

            <div className={`ml-auto text-sm font-medium ${getStatusColor()}`}>
              {getStatusText()}
            </div>
          </div>

          <div className="border-2 border-gray-200 rounded-lg p-6 min-h-[300px] bg-gray-50">
            <h3 className="text-lg font-semibold text-gray-700 mb-4">
              Transcripts
            </h3>
            
              {transcripts.length === 0 ? (
                <p className="text-gray-400 italic">
                  {isRecording
                    ? 'Start speaking to see transcriptions appear here...'
                    : 'Click "Start Recording" to begin transcription'}
                </p>
              ) : (
                <div className="space-y-3">
                  {transcripts.map((item, index) => (
                    <div
                      key={index}
                      className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 flex justify-between items-start gap-4"
                    >
                      <div>
                        <p className="text-gray-800 leading-relaxed">{item.text}</p>
                      </div>
                      <div className="text-xs text-slate-400 text-right">
                        {formatTime(item.ts)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
          </div>

          <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
            <p className="text-sm text-gray-700">
              💡 <strong>Tip:</strong> Speak clearly into your microphone. The transcription will appear in real-time as you speak.
            </p>
            <p className="text-sm text-gray-600 mt-2">
              🔧 <strong>Debug:</strong> Check the browser console (F12) to see connection status and messages.
            </p>
            <div className="mt-3 text-sm">
              <strong>Backend:</strong>{' '}
              <span className="ml-2 text-gray-700">
                {backendStatus === null
                  ? 'Not checked'
                  : backendStatus === 'checking'
                  ? 'Checking...'
                  : backendStatus}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}