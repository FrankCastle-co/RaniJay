import React, { useState, useRef, useEffect } from "react";
import { Sparkles, Send, X, ArrowRight, CornerDownLeft, MessageSquare } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { translations } from "../translations";

interface Message {
  id: string;
  sender: "user" | "ai";
  text: string;
  timestamp: Date;
}

interface AIChatProps {
  lang?: "fr" | "ar";
}

export const AIChat: React.FC<AIChatProps> = ({ lang = "fr" }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const t = translations[lang];

  // Set initial welcome message when language changes
  useEffect(() => {
    setMessages([
      {
        id: "welcome",
        sender: "ai",
        text: t.chatWelcome,
        timestamp: new Date()
      }
    ]);
  }, [lang, t.chatWelcome]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  const handleSend = async (e?: React.FormEvent, customText?: string) => {
    e?.preventDefault();
    const textToSend = customText || input;
    if (!textToSend.trim() || isLoading) return;

    const userMsg: Message = {
      id: "u-" + Math.random().toString(36).substring(2, 9),
      sender: "user",
      text: textToSend,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMsg]);
    if (!customText) {
      setInput("");
    }
    setIsLoading(true);

    try {
      const response = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userMsg.text })
      });
      const data = await response.json();

      const aiMsg: Message = {
        id: "ai-" + Math.random().toString(36).substring(2, 9),
        sender: "ai",
        text: data.text || (lang === "ar" ? "عذراً، لم أتمكن من الحصول على إجابة." : "Désolé, je n'ai pas pu obtenir de réponse."),
        timestamp: new Date()
      };

      setMessages(prev => [...prev, aiMsg]);
    } catch (err) {
      console.error(err);
      const errMsg: Message = {
        id: "err-" + Math.random().toString(36).substring(2, 9),
        sender: "ai",
        text: lang === "ar" 
          ? "عذراً! حدث خطأ في الاتصال. خوادم راني جاي نشطة ولكن تم إبطاء الاتصال بالذكاء الاصطناعي. يرجى إعادة المحاولة."
          : "Oups! Une petite erreur de connexion s'est produite. Les serveurs de RaniJay sont actifs, mais la connexion IA a été ralentie. N'hésitez pas à rafraîchir ou retenter.",
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const fastQuestions = [
    t.chatFast1,
    t.chatFast2,
    t.chatFast3,
    t.chatFast4
  ];

  return (
    <>
      {/* Floating Button */}
      <div className={`fixed bottom-6 ${lang === "ar" ? "left-6" : "right-6"} z-50`}>
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setIsOpen(true)}
          className="flex items-center gap-2.5 px-5 py-4 bg-brand-primary text-white font-semibold rounded-full shadow-xl shadow-brand-primary/20 hover:shadow-brand-accent/30 border border-brand-accent/40 cursor-pointer transition-all"
        >
          <Sparkles className="w-5 h-5 text-brand-accent animate-pulse" />
          <span>{lang === "ar" ? "مساعد راني جاي" : "RaniJay AI Advisor"}</span>
          <span className="flex h-2 w-2 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-accent opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-accent"></span>
          </span>
        </motion.button>
      </div>

      {/* Chat Drawer/Overlay */}
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-end pointer-events-none p-6" dir={lang === "ar" ? "rtl" : "ltr"}>
            {/* Backdrop click-through */}
            <div className="absolute inset-0 bg-slate-900/15 dark:bg-slate-900/40 backdrop-blur-xs pointer-events-auto" onClick={() => setIsOpen(false)} />

            {/* Chat Box Container */}
            <motion.div
              initial={{ opacity: 0, y: 50, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 50, scale: 0.95 }}
              transition={{ type: "spring", damping: 25, stiffness: 350 }}
              className={`w-full max-w-md h-[550px] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-100 dark:border-slate-800 flex flex-col pointer-events-auto relative z-10 overflow-hidden ${lang === "ar" ? "mr-auto ml-0" : "ml-auto mr-0"}`}
            >
              {/* Header */}
              <div className="p-4 bg-gradient-to-r from-brand-primary to-brand-secondary text-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-brand-accent/20 rounded-xl flex items-center justify-center border border-brand-accent/30">
                    <Sparkles className="w-5 h-5 text-brand-accent" />
                  </div>
                  <div className="text-left">
                    <h3 className="font-bold text-sm leading-tight">{t.chatTitle}</h3>
                    <p className="text-[10px] text-brand-light">{t.chatSubtitle}</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1 rounded-lg hover:bg-white/10 text-white/80 hover:text-white transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Chat Area */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50 dark:bg-slate-950/20">
                {messages.map((m) => {
                  const isUser = m.sender === "user";
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl p-3.5 text-xs leading-relaxed shadow-xs ${
                          isUser
                            ? "bg-brand-primary text-white font-medium rounded-tr-none"
                            : "bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-none border border-slate-100 dark:border-slate-700/60"
                        }`}
                      >
                        <p>{m.text}</p>
                        <span className="block text-[8px] text-slate-400 mt-1.5 text-right">
                          {m.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {isLoading && (
                  <div className="flex justify-start">
                    <div className="bg-white dark:bg-slate-800 rounded-2xl rounded-tl-none p-3.5 border border-slate-100 dark:border-slate-700/60 flex items-center gap-2">
                      <span className="w-1.5 h-1.5 bg-brand-accent rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></span>
                      <span className="w-1.5 h-1.5 bg-brand-accent rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></span>
                      <span className="w-1.5 h-1.5 bg-brand-accent rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></span>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Bottom Quick Suggestion Pills */}
              {messages.length === 1 && (
                <div className="px-4 py-2 bg-slate-50 dark:bg-slate-950/40 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
                  <p className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">
                    {lang === "ar" ? "أسئلة مقترحة :" : "Suggestions rapides :"}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {fastQuestions.map((q, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleSend(undefined, q)}
                        className="text-left text-[10px] px-2.5 py-1.5 bg-white hover:bg-brand-light/30 dark:bg-slate-800 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-300 rounded-lg border border-slate-150 dark:border-slate-700/60 transition flex items-center justify-between cursor-pointer group"
                      >
                        <span className="truncate pr-1 font-medium">{q}</span>
                        <ArrowRight className="w-3 h-3 text-brand-accent shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Input Form */}
              <form
                onSubmit={handleSend}
                className="p-3 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 flex gap-2 items-center"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={t.chatPlaceholder}
                  className="flex-1 bg-slate-50 dark:bg-slate-950 text-xs rounded-xl px-3.5 py-2.5 border border-slate-100 dark:border-slate-800 focus:outline-hidden focus:ring-1 focus:ring-brand-accent dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || isLoading}
                  className="w-10 h-10 bg-brand-primary hover:bg-brand-secondary text-brand-accent rounded-xl flex items-center justify-center shadow-xs transition disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
