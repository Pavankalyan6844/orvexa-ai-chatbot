
import os
import json
import requests
from dotenv import load_dotenv

load_dotenv()

BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
MODEL = os.getenv("OLLAMA_MODEL", "llama3.2:1b")

SYSTEM_PROMPT = """
You are Orvexa AI, a helpful and intelligent AI assistant.

Instructions:
1. Remember and use the conversation history when answering.
2. Understand follow-up messages using the previous conversation.
3. When the user says "continue", continue from where your previous
   response ended. Do not repeat information already provided.
4. Give clear, accurate and useful answers.
5. Use Markdown formatting for headings, lists and code examples.
6. If you do not understand the context, ask a clarification question.
7. Do not invent information.
"""


def prepare_messages(messages):
    """Add Orvexa AI instructions to the conversation."""

    return [
        {
            "role": "system",
            "content": SYSTEM_PROMPT
        },
        *messages
    ]


def get_ollama_payload(messages, stream=False):
    return {
        "model": MODEL,
        "messages": prepare_messages(messages),
        "stream": stream,
        "options": {
            "temperature": 0.7,
            "repeat_penalty": 1.15,
            "num_ctx": 4096
        }
    }


def generate_ai_response(messages):
    """Generate a complete AI response."""

    response = requests.post(
        f"{BASE_URL}/api/chat",
        json=get_ollama_payload(messages, stream=False),
        timeout=180
    )

    response.raise_for_status()

    return response.json()["message"]["content"]


def generate_ai_response_stream(messages):
    """Generate an AI response progressively."""

    with requests.post(
        f"{BASE_URL}/api/chat",
        json=get_ollama_payload(messages, stream=True),
        stream=True,
        timeout=(10, 300)
    ) as response:

        response.raise_for_status()

        for line in response.iter_lines():
            if not line:
                continue

            data = json.loads(line)

            content = data.get("message", {}).get("content", "")

            if content:
                yield content

            if data.get("done"):
                break
