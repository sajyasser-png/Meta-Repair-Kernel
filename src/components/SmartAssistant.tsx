import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Loader2, Trash2, MessageSquare } from 'lucide-react';
import { ChatMessage, ThemeType, AgentState, AgentType } from '../types';
import ReactMarkdown from 'react-markdown';
import { THEME_TOKENS } from '../themeTokens';
import { Lang, UI_COPY } from '../i18n';

interface SmartAssistantProps {
  appTheme: ThemeType;
  lang: Lang;
  contextDefect: string;
  agents: Record<AgentType, AgentState>;
  activeModel: string;
}

export function SmartAssistant({
  appTheme,
  lang,
  contextDefect,
  agents,
  activeModel,
}: SmartAssistantProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const t = THEME_TOKENS[appTheme];
  const copy = UI_COPY[lang];

  useEffect(() => {
    if (scrollRef.current) {
      if (typeof scrollRef.current.scrollTo === 'function') {
        scrollRef.current.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: 'smooth',
        });
      } else {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    }
  }, [messages, isLoading]);

  const handleSendMessage = async (text: string) => {
    if (!text.trim() || isLoading) return;

    const newUserMsg: ChatMessage = { id: Date.now().toString(), role: 'user', text };
    setMessages((prev) => [...prev, newUserMsg]);
    setInput('');
    setIsLoading(true);

    const cleanModel = (activeModel || 'gemini-3-flash-preview').replace(/^models\//, '');

    const currentContext = {
      defect: contextDefect,
      archeologist: agents.archeologist.content,
      telemetry: agents.telemetry.content,
      architect: agents.architect.content,
      modelUsed: cleanModel,
    };

    try {
      const apiMessages = [...messages, newUserMsg].map((m) => ({
        role: m.role,
        parts: [{ text: m.text }],
      }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: apiMessages, context: currentContext, lang }),
      });

      if (!res.ok) throw new Error('Failed to chat');

      const data = await res.json();
      const newBotMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: data.text,
      };
      setMessages((prev) => [...prev, newBotMsg]);
    } catch (err) {
      console.error('Chat Error', err);
      const errorMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: copy.assistantError,
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const hasContext = agents.architect.status === 'completed';

  const isRtl = lang === 'ar';
  const displayModel = (activeModel || 'gemini-3-flash-preview').replace(/^models\//, '');

  return (
    <section
      dir={isRtl ? 'rtl' : 'ltr'}
      aria-label={copy.assistantTitle}
      className={`flex flex-col h-[460px] border ${t.windowSurface} ${t.radius} overflow-hidden transition-colors`}
    >
      {/* Window Header Bar */}
      <div className={`px-4 py-3 border-b flex items-center justify-between gap-3 ${t.windowHeader}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 shrink-0 border flex items-center justify-center ${
              t.isTerminal ? 'rounded-none' : 'rounded-lg'
            } ${t.accentSoft}`}
          >
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0 text-start">
            <h3 className={`text-sm font-semibold truncate ${t.textPrimary}`}>
              {copy.assistantTitle}
            </h3>
            <p dir="ltr" className={`text-[11px] font-mono truncate ${isRtl ? 'text-right' : 'text-left'} ${t.textMuted}`}>
              {displayModel}
            </p>
          </div>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => setMessages([])}
            title={copy.clearNotes}
            aria-label={copy.clearNotes}
            className={`h-8 px-2.5 flex items-center gap-1.5 text-xs ${t.btnRadius} ${t.dangerGhostBtn} transition-colors cursor-pointer`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{copy.clearNotes}</span>
          </button>
        )}
      </div>

      {/* Chat Viewport */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4" ref={scrollRef}>
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center px-6 py-4 space-y-3">
            <MessageSquare className={`w-7 h-7 opacity-40 ${t.textMuted}`} />
            <p className={`text-sm max-w-md leading-relaxed ${t.textMuted}`}>
              {copy.assistantEmpty}
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
          >
            <div
              className={`w-8 h-8 shrink-0 border flex items-center justify-center ${
                t.isTerminal ? 'rounded-none' : 'rounded-lg'
              } ${
                msg.role === 'user'
                  ? `${t.accentBg} ${t.isTerminal ? 'text-black border-green-400' : 'text-white border-transparent'}`
                  : `${t.windowSubSurface} ${t.textSecondary}`
              }`}
            >
              {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
            </div>

            <div
              className={`max-w-[82%] border px-3.5 py-2.5 text-sm text-start ${t.innerRadius} ${
                msg.role === 'user'
                  ? `${t.accentSoft}`
                  : `${t.windowSubSurface} ${t.textPrimary}`
              }`}
            >
              <div
                dir={isRtl ? 'rtl' : 'auto'}
                className={`prose prose-rtl prose-sm max-w-none prose-p:leading-relaxed ${t.proseClass}`}
              >
                <ReactMarkdown>{msg.text}</ReactMarkdown>
              </div>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex gap-3">
            <div
              className={`w-8 h-8 shrink-0 border flex items-center justify-center ${
                t.isTerminal ? 'rounded-none' : 'rounded-lg'
              } ${t.windowSubSurface} ${t.textSecondary}`}
            >
              <Bot className="w-4 h-4" />
            </div>
            <div className={`flex items-center gap-2 px-3.5 py-2.5 border text-xs ${t.innerRadius} ${t.windowSubSurface} ${t.textMuted}`}>
              <Loader2 className={`w-3.5 h-3.5 animate-spin ${t.accentText}`} />
              <span>{copy.analyzing}</span>
            </div>
          </div>
        )}
      </div>

      {/* Quick Prompt Actions Bar */}
      {hasContext && messages.length === 0 && (
        <div className={`px-4 py-2.5 border-t flex flex-wrap gap-2 ${t.border}`}>
          {copy.quickActions.map((action) => (
            <button
              key={action}
              type="button"
              onClick={() => handleSendMessage(action)}
              className={`px-3 py-1.5 text-xs font-medium border transition-all whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.secondaryBtn} ${t.accentRing}`}
            >
              {action}
            </button>
          ))}
        </div>
      )}

      {/* Message Composer Bar */}
      <div className={`p-3 border-t ${t.windowHeader}`}>
        <div className="flex gap-2">
          <input
            type="text"
            dir={isRtl ? 'rtl' : 'auto'}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSendMessage(input)}
            placeholder={copy.assistantPlaceholder}
            className={`flex-1 min-w-0 h-10 px-3.5 text-sm text-start border transition-all ${t.innerRadius} ${t.inputBg} outline-none`}
            disabled={isLoading}
          />
          <button
            type="button"
            onClick={() => handleSendMessage(input)}
            disabled={!input.trim() || isLoading}
            title={copy.assistantSend}
            aria-label={copy.assistantSend}
            className={`h-10 px-4 flex items-center justify-center gap-2 text-sm font-medium transition-all shrink-0 cursor-pointer disabled:cursor-not-allowed ${t.btnRadius} ${t.primaryBtn} ${t.accentRing}`}
          >
            <Send className="w-4 h-4 rtl:-scale-x-100" />
          </button>
        </div>
      </div>
    </section>
  );
}
