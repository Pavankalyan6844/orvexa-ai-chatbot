
import { useState, useRef, useEffect } from "react";

import {
  Menu,
  Plus,
  MessageSquare,
  Sparkles,
  Send,
  User,
  PanelLeftClose,
  Pencil,
  Trash2,
  Bot,
  Square,
    Copy,
  RefreshCw,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import "./App.css";

import {
  getConversations,
  createConversation,
  getConversation,
  streamConversationMessage,
  renameConversation,
  deleteConversation,
  regenerateConversationMessage
} from "./Services/api";

function App() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [conversations, setConversations] = useState([]);

  const [activeConversationId, setActiveConversationId] = useState(null);

  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const bottomRef = useRef(null);

  const abortControllerRef = useRef(null);

  // Scroll to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, loading]);

  // Extract conversation list from API response
  const extractConversations = (data) => {
    if (Array.isArray(data)) return data;
    return data?.conversations || data?.results || [];
  };

  // Load sidebar conversations
  const loadConversations = async () => {
    try {
      const data = await getConversations();
      const list = extractConversations(data);

      setConversations(list);

      return list;
    } catch (error) {
      console.error("Unable to load conversations:", error);
      return [];
    }
  };

  // Load a selected conversation and its messages
  const selectConversation = async (id) => {
    if (loading || !id) return;

    setActiveConversationId(id);
    setMessage("");
    setMessages([]);
    setHistoryLoading(true);

    try {
      const data = await getConversation(id);
      const conversation = data.conversation || data;

      setMessages(conversation.messages || []);
    } catch (error) {
      console.error("Unable to load conversation:", error);
    } finally {
      setHistoryLoading(false);
    }
  };

  // Load conversations when the app starts
  useEffect(() => {
    const initializeChat = async () => {
      const list = await loadConversations();

      if (list.length > 0) {
        await selectConversation(list[0].id);
      }
    };

    initializeChat();

    // Run only when the component mounts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Create a new conversation
  const newChat = async () => {
    if (loading) return;

    try {
      const data = await createConversation("New Chat");
      const conversation = data.conversation || data;

      setConversations((previous) => [
        conversation,
        ...previous.filter((item) => item.id !== conversation.id),
      ]);

      setActiveConversationId(conversation.id);
      setMessages([]);
      setMessage("");
    } catch (error) {
      console.error("Unable to create conversation:", error);
      alert("Unable to create a new chat. Please check Django.");
    }
  };

  // Send message


const handleSend = async (e) => {
  e?.preventDefault();

  if (!message.trim() || loading) return;

  const userMessage = message.trim();

  setMessage("");
  setLoading(true);

  setMessages((previous) => [
    ...previous,
    {
      role: "user",
      content: userMessage,
    },
    {
      role: "assistant",
      content: "",
      streaming: true,
    },
  ]);

  let conversationId = activeConversationId;
  const controller = new AbortController();

  abortControllerRef.current = controller;

  try {
    // Create conversation if none is selected
    if (!conversationId) {
      const createdData = await createConversation("New Chat");
      const conversation = createdData.conversation || createdData;

      conversationId = conversation.id;

      setActiveConversationId(conversationId);

      setConversations((previous) => [
        conversation,
        ...previous,
      ]);
    }

    // Stream AI response
    const result = await streamConversationMessage(
      conversationId,
      userMessage,
      (chunk) => {
        setMessages((previous) => {
          const updated = [...previous];
          const lastIndex = updated.length - 1;

          updated[lastIndex] = {
            ...updated[lastIndex],
            content: updated[lastIndex].content + chunk,
          };

          return updated;
        });
      },
      controller.signal
    );

    // Mark response as completed
    setMessages((previous) =>
      previous.map((msg, index) =>
        index === previous.length - 1
          ? {
              ...msg,
              id: result.message_id,
              streaming: false,
            }
          : msg
      )
    );

  } catch (error) {
    if (error.name === "AbortError") {
      console.log("Generation stopped by user.");

      setMessages((previous) =>
        previous.map((msg, index) =>
          index === previous.length - 1
            ? { ...msg, streaming: false }
            : msg
        )
      );

    } else {
      console.error("Streaming API error:", error);

      setMessages((previous) => {
        const updated = [...previous];
        const lastIndex = updated.length - 1;

        updated[lastIndex] = {
          ...updated[lastIndex],
          content:
            updated[lastIndex].content ||
            "Sorry, something went wrong while generating the response.",
          streaming: false,
        };

        return updated;
      });
    }

  } finally {
    abortControllerRef.current = null;
    setLoading(false);
    await loadConversations();
  }
};


  // Rename conversation
  const handleRename = async (conversation) => {
    const newTitle = window.prompt(
      "Enter a new conversation name:",
      conversation.title
    );

    if (!newTitle || !newTitle.trim()) return;

    try {
      await renameConversation(
        conversation.id,
        newTitle.trim()
      );

      await loadConversations();
    } catch (error) {
      console.error("Rename error:", error);
      alert("Unable to rename conversation.");
    }
  };

  // Delete conversation
  const handleDelete = async (conversation) => {
    const confirmed = window.confirm(
      `Delete "${conversation.title}"?`
    );

    if (!confirmed) return;

    try {
      await deleteConversation(conversation.id);

      const remaining = conversations.filter(
        (item) => item.id !== conversation.id
      );

      setConversations(remaining);

      if (activeConversationId === conversation.id) {
        setActiveConversationId(null);
        setMessages([]);

        if (remaining.length > 0) {
          await selectConversation(remaining[0].id);
        }
      }
    } catch (error) {
      console.error("Delete error:", error);
      alert("Unable to delete conversation.");
    }
  };

const stopGenerating = () => {
  abortControllerRef.current?.abort();
};

const handleCopy = async (content) => {
  try {
    await navigator.clipboard.writeText(content);
    alert("Response copied!");
  } catch (error) {
    console.error("Copy failed:", error);
  }
};


const handleRegenerate = async (index) => {
  if (loading || !activeConversationId) return;

  // Only regenerate the latest assistant response
  if (index !== messages.length - 1) return;

  const controller = new AbortController();
  abortControllerRef.current = controller;

  setLoading(true);

  // Replace the old assistant response with an empty one
  setMessages((previous) => [
    ...previous.slice(0, index),
    {
      role: "assistant",
      content: "",
      streaming: true,
    },
  ]);

  try {
    const result = await regenerateConversationMessage(
      activeConversationId,
      (chunk) => {
        setMessages((previous) => {
          const updated = [...previous];
          const lastIndex = updated.length - 1;

          updated[lastIndex] = {
            ...updated[lastIndex],
            content: updated[lastIndex].content + chunk,
          };

          return updated;
        });
      },
      controller.signal
    );

    setMessages((previous) =>
      previous.map((msg, i) =>
        i === previous.length - 1
          ? {
              ...msg,
              id: result.message_id,
              streaming: false,
            }
          : msg
      )
    );
  } catch (error) {
    if (error.name === "AbortError") {
      console.log("Regeneration stopped.");
    } else {
      console.error("Regeneration error:", error);
    }

    setMessages((previous) =>
      previous.map((msg, i) =>
        i === previous.length - 1
          ? { ...msg, streaming: false }
          : msg
      )
    );
  } finally {
    abortControllerRef.current = null;
    setLoading(false);
    await loadConversations();
  }
};



  return (
    <div className="app-container">

      {/* Sidebar */}
      {sidebarOpen && (
        <aside className="sidebar">

          <div className="sidebar-header">
            <div className="brand">
              <div className="brand-icon">
                <Sparkles size={20} />
              </div>
              <span>Orvexa AI</span>
            </div>

            <button
              className="icon-button"
              onClick={() => setSidebarOpen(false)}
              title="Close sidebar"
            >
              <PanelLeftClose size={19} />
            </button>
          </div>

          <button
            className="new-chat"
            onClick={newChat}
            disabled={loading}
          >
            <Plus size={18} />
            <span>New chat</span>
          </button>

          <div className="sidebar-section">
            <p className="section-label">YOUR WORKSPACE</p>

            <div className="conversation-list">
              {conversations.map((conversation) => (
                <div
                  key={conversation.id}
                  className={`history-item ${
                    activeConversationId === conversation.id
                      ? "active"
                      : ""
                  }`}
                >
                  <button
                    className="history-select"
                    onClick={() => selectConversation(conversation.id)}
                    disabled={loading || historyLoading}
                    title={conversation.title}
                  >
                    <MessageSquare size={17} />
                    <span>{conversation.title || "New Chat"}</span>
                  </button>

                  <div className="history-actions">
                    <button
                      className="history-action-button"
                      onClick={() => handleRename(conversation)}
                      title="Rename conversation"
                    >
                      <Pencil size={14} />
                    </button>

                    <button
                      className="history-action-button"
                      onClick={() => handleDelete(conversation)}
                      title="Delete conversation"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="sidebar-bottom">
            <div className="model-card">
              <div className="model-icon">
                <Bot size={20} />
              </div>

              <div>
                <p className="model-name">Llama 3.2</p>
                <p className="model-status">
                  <span className="online-dot"></span>
                  Running locally
                </p>
              </div>
            </div>

            <p className="sidebar-version">
              Orvexa AI · Version 1.0
            </p>
          </div>

        </aside>
      )}

      {/* Main content */}
      <main className="chat-area">

        {/* Header */}
        <header className="top-header">

          <div className="header-left">
            {!sidebarOpen && (
              <button
                className="icon-button"
                onClick={() => setSidebarOpen(true)}
              >
                <Menu size={21} />
              </button>
            )}

            <span className="header-title">Orvexa AI</span>
          </div>

          <div className="header-right">
            <span className="header-status">
              <span className="online-dot"></span>
              Local AI
            </span>
          </div>

        </header>

        {/* Conversation */}
        <section className="chat-content">

          {historyLoading ? (
            <div className="welcome-screen">
              <p>Loading conversation...</p>
            </div>
          ) : messages.length === 0 ? (

            <div className="welcome-screen">

              <div className="welcome-icon">
                <Sparkles size={32} />
              </div>

              <h1>How can I help you today?</h1>

              <p>
                Ask questions, explore ideas, or create something amazing.
              </p>

              <div className="suggestion-grid">

                <button
                  onClick={() => setMessage("Explain Python with examples")}
                >
                  <span>💻</span>
                  <div>
                    <strong>Learn programming</strong>
                    <small>Explore Python and coding</small>
                  </div>
                </button>

                <button
                  onClick={() => setMessage("Help me build a React project")}
                >
                  <span>⚛️</span>
                  <div>
                    <strong>Build a project</strong>
                    <small>Get help with development</small>
                  </div>
                </button>

                <button
                  onClick={() => setMessage("Give me creative project ideas")}
                >
                  <span>💡</span>
                  <div>
                    <strong>Get creative ideas</strong>
                    <small>Discover something new</small>
                  </div>
                </button>

                <button
                  onClick={() => setMessage("Explain artificial intelligence")}
                >
                  <span>🤖</span>
                  <div>
                    <strong>Explore AI</strong>
                    <small>Understand AI concepts</small>
                  </div>
                </button>

              </div>
            </div>

          ) : (

            <div className="messages">

              {messages.map((msg, index) => (

                <div
                  key={msg.id || index}
                  className={`message-row ${msg.role}`}
                >

                  <div className={`message-avatar ${msg.role}`}>
                    {msg.role === "assistant" ? (
                      <Sparkles size={18} />
                    ) : (
                      <User size={18} />
                    )}
                  </div>

                  <div className="message-body">

                    <div className="message-author">
                      {msg.role === "assistant" ? "Orvexa AI" : "You"}
                    </div>

                    <div className="message-text">
                      {msg.role === "assistant" ? (
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {msg.content}
                        </ReactMarkdown>
                      ) : (
                        msg.content
                      )}

  {msg.role === "assistant" &&
  msg.content &&
  !msg.streaming && (
    <div className="message-actions">
      <button
        onClick={() => handleCopy(msg.content)}
        title="Copy response"
      >
        <Copy size={15} />
      </button>

      {index === messages.length - 1 && (
        <button
          onClick={() => handleRegenerate(index)}
          disabled={loading}
          title="Regenerate response"
        >
          <RefreshCw size={15} />
        </button>
      )}
    </div>
)}
                    </div>

                  </div>

                </div>

              ))}

             {loading && messages[messages.length - 1]?.content === "" && (
                <div className="message-row assistant">

                  <div className="message-avatar assistant">
                    <Sparkles size={18} />
                  </div>

                  <div className="message-body">
                    <div className="message-author">Orvexa AI</div>

                    <div className="typing-indicator">
                      <span></span>
                      <span></span>
                      <span></span>
                    </div>
                  </div>

                </div>
              )}

              <div ref={bottomRef} />

            </div>
          )}

        </section>

        {/* Input area */}
        <footer className="input-container">

          <form className="input-box" onSubmit={handleSend}>

            <textarea
              placeholder="Message Orvexa AI..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              rows={1}
              disabled={loading}
            />

        {loading ? (
  <button
    type="button"
    className="send-button stop-button"
    onClick={stopGenerating}
    title="Stop generating"
  >
    <Square size={16} fill="currentColor" />
  </button>
) : (
  <button
    type="submit"
    className="send-button"
    disabled={!message.trim()}
    title="Send message"
  >
    <Send size={18} />
  </button>
)}

          </form>

          <p className="input-footer">
            <Sparkles size={12} />
            Powered by Ollama · AI can make mistakes
          </p>

        </footer>

      </main>
    </div>
  );
}

export default App;
