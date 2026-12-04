
import logging

from django.shortcuts import get_object_or_404

import json

from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404

from rest_framework.views import APIView
from rest_framework.permissions import AllowAny

from .models import Conversation, Message
from .seralizers import ConversationMessageSeralizer
from .ai_service import generate_ai_response_stream

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import AllowAny

from .seralizers import ChatSerializer
from .ai_service import generate_ai_response

from .models import Conversation, Message

from .seralizers import (
    ConversationSeralizer,
    ConversationDetailSeralizer,
    ConversationCreateSeralizer,
    ConversationMessageSeralizer
)

logger = logging.getLogger(__name__)



# 1. Create and list conversations
class ConversationListCreateAPIView(APIView):

    permission_classes = [AllowAny]

    def get(self, request):

        conversations = Conversation.objects.all()

        serializer = ConversationSeralizer(
            conversations,
            many=True
        )

        return Response({
            "success": True,
            "conversations": serializer.data
        })

    def post(self, request):

        serializer = ConversationCreateSeralizer(
            data=request.data
        )

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST
            )

        title = serializer.validated_data.get("title") or "New Chat"

        conversation = Conversation.objects.create(
            title=title
        )

        return Response({
            "success": True,
            "conversation": ConversationSeralizer(
                conversation
            ).data
        }, status=status.HTTP_201_CREATED)


# 2. Retrieve, rename and delete conversations
class ConversationDetailAPIView(APIView):

    permission_classes = [AllowAny]

    def get(self, request, pk):

        conversation = get_object_or_404(
            Conversation,
            pk=pk
        )

        serializer = ConversationDetailSeralizer(
            conversation
        )

        return Response({
            "success": True,
            "conversation": serializer.data
        })

    def patch(self, request, pk):

        conversation = get_object_or_404(
            Conversation,
            pk=pk
        )

        serializer = ConversationSeralizer(
            conversation,
            data=request.data,
            partial=True
        )

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST
            )

        serializer.save()

        return Response({
            "success": True,
            "conversation": serializer.data
        })

    def delete(self, request, pk):

        conversation = get_object_or_404(
            Conversation,
            pk=pk
        )

        conversation.delete()

        return Response({
            "success": True,
            "message": "Conversation deleted successfully."
        })


# 3. Send message and save AI response
class ConversationMessageAPIView(APIView):

    permission_classes = [AllowAny]

    def post(self, request, pk):

        conversation = get_object_or_404(
            Conversation,
            pk=pk
        )

        serializer = ConversationMessageSeralizer(
            data=request.data
        )

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST
            )

        user_message = serializer.validated_data["message"]

        # Save user message
        Message.objects.create(
            conversation=conversation,
            role="user",
            content=user_message
        )

        # Get complete conversation history
        previous_messages = conversation.messages.all()

        messages = [
            {
                "role": item.role,
                "content": item.content
            }
            for item in previous_messages
        ]

        try:

            ai_response = generate_ai_response(messages)

            # Save AI response
            assistant_message = Message.objects.create(
                conversation=conversation,
                role="assistant",
                content=ai_response
            )

            # Automatically generate title from first message
            if conversation.title == "New Chat":
                conversation.title = user_message[:50]

            # Update last activity timestamp
            conversation.save()

            return Response({
                "success": True,
                "conversation_id": conversation.id,
                "user_message": user_message,
                "reply": ai_response,
                "message_id": assistant_message.id
            })

        except Exception as e:

            logger.exception("Conversation AI error")

            return Response({
                "success": False,
                "error": str(e)
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
   


class ConversationMessageStreamAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request, pk):
        conversation = get_object_or_404(Conversation, pk=pk)

        serializer = ConversationMessageSeralizer(data=request.data)

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST
            )

        user_message = serializer.validated_data["message"]

        # Save the user's message
        Message.objects.create(
            conversation=conversation,
            role="user",
            content=user_message
        )

        # Automatically generate the conversation title
        if conversation.title == "New Chat":
            conversation.title = user_message[:50]
            conversation.save()

        # Build complete conversation history
        history = [
            {"role": message.role, "content": message.content}
            for message in conversation.messages.all()
        ]

        def event_stream():
            full_response = ""
            assistant_saved = False

            try:
                for chunk in generate_ai_response_stream(history):
                    full_response += chunk

                    yield json.dumps({
                        "type": "chunk",
                        "content": chunk
                    }) + "\n"

                if full_response:
                    assistant_message = Message.objects.create(
                        conversation=conversation,
                        role="assistant",
                        content=full_response
                    )
                    assistant_saved = True
                    conversation.save()

                    yield json.dumps({
                        "type": "done",
                        "message_id": assistant_message.id
                    }) + "\n"

            except GeneratorExit:
                # Client disconnected or stopped generation.
                raise

            except Exception as error:
                logger.exception("Streaming AI response error")

                yield json.dumps({
                    "type": "error",
                    "message": str(error)
                }) + "\n"

            finally:
                # Save partial output when generation is stopped.
                if full_response and not assistant_saved:
                    Message.objects.create(
                        conversation=conversation,
                        role="assistant",
                        content=full_response
                    )
                    conversation.save()

        response = StreamingHttpResponse(
            event_stream(),
            content_type="application/x-ndjson"
        )

        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"

        return response


class ConversationRegenerateStreamAPIView(APIView):
    permission_classes = [AllowAny]

    def post(self, request, pk):
        conversation = get_object_or_404(Conversation, pk=pk)

        # Find the latest user message
        last_user = conversation.messages.filter(
            role="user"
        ).last()

        if not last_user:
            return Response(
                {"error": "No user message found to regenerate."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Remove the assistant response(s) after that user message
        conversation.messages.filter(
            role="assistant",
            created_at__gt=last_user.created_at
        ).delete()

        # Build history ending with the latest user message
        history = [
            {"role": msg.role, "content": msg.content}
            for msg in conversation.messages.all()
            if msg.created_at <= last_user.created_at
        ]

        def event_stream():
            full_response = ""
            assistant_saved = False

            try:
                for chunk in generate_ai_response_stream(history):
                    full_response += chunk

                    yield json.dumps({
                        "type": "chunk",
                        "content": chunk
                    }) + "\n"

                if full_response:
                    assistant_message = Message.objects.create(
                        conversation=conversation,
                        role="assistant",
                        content=full_response
                    )
                    assistant_saved = True
                    conversation.save()

                    yield json.dumps({
                        "type": "done",
                        "message_id": assistant_message.id
                    }) + "\n"

            except GeneratorExit:
                raise

            except Exception as error:
                logger.exception("Regeneration error")

                yield json.dumps({
                    "type": "error",
                    "message": str(error)
                }) + "\n"

            finally:
                if full_response and not assistant_saved:
                    Message.objects.create(
                        conversation=conversation,
                        role="assistant",
                        content=full_response
                    )
                    conversation.save()

        response = StreamingHttpResponse(
            event_stream(),
            content_type="application/x-ndjson"
        )

        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"

        return response

class ChatAPIView(APIView):

    permission_classes = [AllowAny]

    def post(self, request):

        serializer = ChatSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "errors": serializer.errors
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        message = serializer.validated_data["message"]
        history = serializer.validated_data["history"]

        messages = history + [
            {
                "role": "user",
                "content": message
            }
        ]

        try:

            ai_response = generate_ai_response(messages)

            return Response({
                "success": True,
                "provider": "ollama",
                "reply": ai_response
            })

        except Exception as e:

            logger.exception("Ollama chatbot error")

            return Response(
                {
                    "success": False,
                    "error": str(e)
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
