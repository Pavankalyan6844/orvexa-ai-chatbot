
from rest_framework import serializers
from .models import Message,Conversation

class ChatSerializer(serializers.Serializer):

    message = serializers.CharField(
        required=True,
        allow_blank=False
    )

    history = serializers.ListField(
        child=serializers.DictField(),
        required=False,
        default=list
    )

    def validate_history(self, history):

        if len(history) > 30:
            raise serializers.ValidationError(
                "Maximum 30 previous messages allowed."
            )

        for item in history:

            if item.get("role") not in ["user", "assistant"]:
                raise serializers.ValidationError(
                    "Invalid message role."
                )

            if not isinstance(item.get("content"), str):
                raise serializers.ValidationError(
                    "Message content must be text."
                )

        return history

class MessageSeralizer(serializers.ModelSerializer):
    class Meta:
        model = Message
        fields = [
            "id",
            "role",
            "content",
            "created_at"
        ]
        
class ConversationSeralizer(serializers.ModelSerializer):
    class Meta:
        model = Conversation
        fields = [
            "id",
            "title",
            "created_at",
            "updated_at"
        ]
        
class ConversationDetailSeralizer(serializers.ModelSerializer):
    messages = MessageSeralizer(many=True, read_only = True)
    
    class Meta:
        model = Conversation    
        fields = [
            "id",
            "title",
            "created_at",
            "updated_at",
            "messages"
        ]
        
class ConversationCreateSeralizer(serializers.ModelSerializer):
    class Meta:
        model = Conversation
        fields = ["title"]
        extra_kwargs = {
            "title": {
                "required":False,
                "allow_blank": True
            }
        }

class ConversationMessageSeralizer(serializers.Serializer):
    message = serializers.CharField(
        required = True,
        allow_blank= False
    )