import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageCircle, X, Send, Trash2, Sparkles, Loader2, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { usePlaneNavigate } from '../context/PlaneTransitionContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const SUGGESTIONS = [
  'Show my current budget summary',
  'Reduce budget by 10%',
  'Move Charminar to day 2',
  'Open the Hotel Finder for me',
];

export function ChatbotWidget() {
  const { user, activeTripId, refreshTrips } = useAuth();
  const planeNavigate = usePlaneNavigate();
  const { showToast } = useToast();

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceReplyOn, setVoiceReplyOn] = useState(false);
  const scrollRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    if (user && open && messages.length === 0) {
      api
        .getChatHistory()
        .then((res) => {
          if (res.messages?.length) {
            setMessages(res.messages);
          } else {
            setMessages([
              {
                role: 'model',
                text: `Hi ${user.name?.split(' ')[0] || 'there'}! I am TravelGenie Assistant. Ask me about your trip, budget, local food, or ask me to move a stop or reduce your budget.`,
              },
            ]);
          }
        })
        .catch(() => {});
    }
  }, [user, open, messages.length]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop?.();
        window.speechSynthesis?.cancel?.();
      } catch {
        // ignore cleanup errors
      }
    };
  }, []);

  if (!user) return null;

  const speakReply = (text) => {
    if (!voiceReplyOn || !text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text.slice(0, 420));
      utter.rate = 1.02;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore TTS errors
    }
  };

  const toggleMic = () => {
    if (typeof window === 'undefined') return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Voice recognition is not supported in this browser.', 'error');
      return;
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const sendMessage = async (textOverride) => {
    const text = (textOverride ?? input).trim();
    if (!text || streaming) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text }, { role: 'model', text: '' }]);
    setStreaming(true);

    let assembledReply = '';
    try {
      await api.streamChat({
        message: text,
        activeTripId,
        onChunk: (chunk) => {
          assembledReply += chunk;
          setMessages((prev) => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            if (last && last.role === 'model') {
              copy[copy.length - 1] = { ...last, text: (last.text || '') + chunk };
            }
            return copy;
          });
        },
        onAction: (action) => {
          if (action.type === 'trip_updated') {
            refreshTrips();
            showToast('Itinerary updated by TravelGenie Assistant');
          } else if (action.type === 'budget_updated') {
            refreshTrips();
            showToast('Trip budget adjusted by TravelGenie Assistant');
          } else if (action.type === 'navigate' && action.route) {
            planeNavigate(action.route, null, action.route);
          }
        },
        onDone: () => {
          speakReply(assembledReply);
        },
        onError: (errMsg) => {
          setMessages((prev) => {
            const copy = [...prev];
            copy[copy.length - 1] = { role: 'model', text: `Notice: ${errMsg}` };
            return copy;
          });
        },
      });
    } catch (err) {
      setMessages((prev) => {
        const copy = [...prev];
        copy[copy.length - 1] = {
          role: 'model',
          text: err.message || 'Unable to reach TravelGenie Assistant right now.',
        };
        return copy;
      });
    } finally {
      setStreaming(false);
    }
  };

  const handleClear = async () => {
    await api.clearChatHistory().catch(() => {});
    setMessages([
      {
        role: 'model',
        text: 'Chat cleared. How can I help plan your next journey?',
      },
    ]);
  };

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="mb-3 w-[calc(100vw-2rem)] sm:w-96 h-[490px] max-h-[72vh] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-sky-600 to-teal-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                <span className="font-display font-semibold text-sm">TravelGenie Voice & Chat</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = !voiceReplyOn;
                    setVoiceReplyOn(next);
                    if (!next) window.speechSynthesis?.cancel?.();
                  }}
                  title={voiceReplyOn ? 'Mute spoken replies' : 'Speak AI replies'}
                  aria-label="Toggle spoken replies"
                  className="p-1.5 rounded-lg hover:bg-white/15 transition-colors"
                >
                  {voiceReplyOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 opacity-80" />}
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  title="Clear chat"
                  aria-label="Clear chat history"
                  className="p-1.5 rounded-lg hover:bg-white/15 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close assistant"
                  className="p-1.5 rounded-lg hover:bg-white/15 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 text-sm">
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-sky-600 text-white rounded-br-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-bl-sm'
                    }`}
                  >
                    {m.text || (streaming && i === messages.length - 1 ? 'Thinking...' : '')}
                  </div>
                </div>
              ))}
            </div>

            {/* Suggested chips */}
            <div className="px-3 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
              {SUGGESTIONS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => sendMessage(chip)}
                  disabled={streaming}
                  className="shrink-0 text-xs px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:border-sky-400 transition-colors"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="p-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5"
            >
              <button
                type="button"
                onClick={toggleMic}
                title={listening ? 'Stop listening' : 'Voice input'}
                aria-label="Toggle microphone"
                className={`p-2 rounded-xl border transition-colors ${
                  listening
                    ? 'border-rose-500 bg-rose-500 text-white animate-pulse'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask or say 'move stop to day 2'..."
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500 min-w-0"
              />
              <button
                type="submit"
                disabled={streaming || !input.trim()}
                aria-label="Send message"
                className="p-2.5 rounded-xl bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-40 transition-colors"
              >
                {streaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Toggle TravelGenie Assistant"
        className="w-13 h-13 rounded-2xl bg-gradient-to-br from-sky-600 to-teal-600 text-white shadow-xl hover:shadow-2xl hover:scale-105 active:scale-95 transition-transform flex items-center justify-center"
      >
        {open ? <X className="w-5 h-5" /> : <MessageCircle className="w-6 h-6" />}
      </button>
    </div>
  );
}
