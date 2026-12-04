import axios from 'axios';

const API = axios.create({
    baseURL: "http://127.0.0.1:8000/api",
    headers:{
        "Content-Type": "application/json",
    },
});

// get all conversation 

export const getConversations = async () =>{
    const response = await API.get("/conversations/");
    return response.data
};

// create a conservation 
export const createConversation = async (title="New Chat") =>{
  const response = await API.post("/conversations/", {title});
  return response.data;
};

// get one conversation with id 
export const getConversation = async(id) =>{
    const response = await API.get(`/conversations/${id}/`);
    return response.data;
};

// send reply to conversation
export const sendConversationMessage = async(id, message) =>{
    const response = await API.post(`/conversations/${id}/messages/`,
        {message}
    );
    return response.data;
}

// Rename a conversation
export const renameConversation = async (id, title) => {
  const response = await API.patch(`/conversations/${id}/`, { title });
  return response.data;
};

// Delete a conversation
export const deleteConversation = async (id) => {
  const response = await API.delete(`/conversations/${id}/`);
  return response.data;
};


export const streamConversationMessage = async (
  id,
  message,
  onChunk,
  signal
) => {
const response = await fetch(
  `http://127.0.0.1:8000/api/conversations/${id}/messages/stream/`,
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message }),
    signal,
  }
);

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Streaming request failed");
  }

  if (!response.body) {
    throw new Error("Streaming is not supported by this response.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";
  let complete = false;
  let result = { message_id: null };

  const processLine = (line) => {
    if (!line.trim()) return;

    const event = JSON.parse(line);

    if (event.type === "chunk") {
      onChunk(event.content);
    } else if (event.type === "done") {
      complete = true;
      result = event;
    } else if (event.type === "error") {
      throw new Error(event.message || "AI generation failed");
    }
  };

  while (true) {
    const { value, done } = await reader.read();

    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      processLine(line);
    }
  }

  buffer += decoder.decode();

  if (buffer.trim()) {
    processLine(buffer);
  }

  if (!complete) {
    throw new Error("The AI stream ended before completion.");
  }

  return result;
};


// Regenerate the latest assistant response
export const regenerateConversationMessage = async (
  id,
  onChunk,
  signal
) => {
  const response = await fetch(
    `http://127.0.0.1:8000/api/conversations/${id}/messages/regenerate/stream/`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      signal,
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Regeneration failed");
  }

  if (!response.body) {
    throw new Error("Streaming is not supported.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";
  let complete = false;
  let result = { message_id: null };

  const processLine = (line) => {
    if (!line.trim()) return;

    const event = JSON.parse(line);

    if (event.type === "chunk") {
      onChunk(event.content);
    } else if (event.type === "done") {
      complete = true;
      result = event;
    } else if (event.type === "error") {
      throw new Error(event.message || "AI generation failed");
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      processLine(line);
    }
  }

  buffer += decoder.decode();

  if (buffer.trim()) {
    processLine(buffer);
  }

  if (!complete) {
    throw new Error("Regeneration ended before completion.");
  }

  return result;
};


export default API;