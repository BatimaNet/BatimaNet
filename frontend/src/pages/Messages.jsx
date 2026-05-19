import { useEffect, useState, useRef } from "react";
import { Link, useParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, Inbox } from "lucide-react";

export default function Messages() {
  const { user } = useAuth();
  const { otherId } = useParams();
  const [threads, setThreads] = useState([]);
  const [messages, setMessages] = useState([]);
  const [otherUser, setOtherUser] = useState(null);
  const [text, setText] = useState("");
  const endRef = useRef(null);

  const loadThreads = () => api.get("/messages/threads").then((r) => setThreads(r.data));
  const loadThread = async (id) => {
    const m = await api.get(`/messages/${id}`);
    setMessages(m.data);
    const u = await api.get(`/users/${id}`);
    setOtherUser(u.data);
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
  };

  useEffect(() => { loadThreads(); }, []);
  useEffect(() => { if (otherId) loadThread(otherId); }, [otherId]);

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim() || !otherId) return;
    await api.post("/messages", { to_user_id: otherId, body: text });
    setText("");
    loadThread(otherId); loadThreads();
  };

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Navbar />
      <main className="mx-auto max-w-7xl w-full px-6 py-8 flex-1 grid lg:grid-cols-12 gap-0 border border-black/10">
        {/* Threads list */}
        <aside className="lg:col-span-4 border-r border-black/10">
          <div className="p-4 border-b border-black/10">
            <div className="overline text-[#6B8E23]">Messagerie</div>
            <h2 className="font-display text-2xl font-bold tracking-tighter">Conversations</h2>
          </div>
          <div>
            {threads.map((t) => (
              <Link
                key={t.user.id}
                to={`/messages/${t.user.id}`}
                data-testid={`thread-${t.user.id}`}
                className={`block p-4 border-b border-black/10 hover:bg-black/5 ${otherId === t.user.id ? "bg-black/5" : ""}`}
              >
                <div className="font-display font-bold">{t.user.name}</div>
                <div className="text-xs text-black/60 truncate mt-1">{t.last_message.body}</div>
              </Link>
            ))}
            {threads.length === 0 && (
              <div className="p-8 text-center text-sm text-black/50">
                <Inbox className="mx-auto h-8 w-8 mb-2 text-black/30" />
                Aucune conversation.
              </div>
            )}
          </div>
        </aside>

        {/* Conversation */}
        <section className="lg:col-span-8 flex flex-col min-h-[60vh]">
          {otherId && otherUser ? (
            <>
              <div className="p-4 border-b border-black/10">
                <div className="overline text-[#6B8E23]">{otherUser.profession || otherUser.role}</div>
                <div className="font-display text-xl font-bold">{otherUser.name}</div>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-3 max-h-[55vh]">
                {messages.map((m) => {
                  const mine = m.from_user_id === user.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-md p-3 ${mine ? "bg-black text-white" : "border border-black bg-white"} text-sm`}>
                        {m.body}
                        <div className={`text-[10px] mt-1 ${mine ? "text-white/50" : "text-black/40"}`}>
                          {new Date(m.created_at).toLocaleString("fr-FR")}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>
              <form onSubmit={send} className="p-3 border-t border-black/10 flex gap-2">
                <Input data-testid="msg-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Écrire un message…" className="rounded-none border-black h-11" />
                <Button data-testid="msg-send" type="submit" className="rounded-none bg-[#6B8E23] hover:bg-black text-white h-11 px-5">
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-black/50 overline">Sélectionnez une conversation</div>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
