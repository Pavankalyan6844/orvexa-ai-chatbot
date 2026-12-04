
from django.urls import path
from .views import ChatAPIView, ConversationRegenerateStreamAPIView
from .views import ConversationMessageStreamAPIView
from .views import (
    ConversationListCreateAPIView,
    ConversationDetailAPIView,
    ConversationMessageAPIView
)
urlpatterns = [
    path('chat/', ChatAPIView.as_view(), name='chat'),
    
    path(
        "conversations/",
        ConversationListCreateAPIView.as_view(),
        name="conversation-list-create"
    ),

    path(
        "conversations/<int:pk>/",
        ConversationDetailAPIView.as_view(),
        name="conversation-detail"
    ),

    path(
        "conversations/<int:pk>/messages/",
        ConversationMessageAPIView.as_view(),
        name="conversation-messages"
    ),
    path(
    "conversations/<int:pk>/messages/stream/",
    ConversationMessageStreamAPIView.as_view(),
    name="conversation-message-stream"
),
    path(
    "conversations/<int:pk>/messages/regenerate/stream/",
    ConversationRegenerateStreamAPIView.as_view(),
    name="regenerate-message-stream"
),
]
