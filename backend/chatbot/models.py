from django.db import models

# Create your models here.
class Conversation(models.Model):
    title = models.CharField(
        max_length=255,
        default="New Chat"
    )
    
    created_at = models.DateTimeField(
        auto_now_add=True
    )
    
    updated_at = models.DateTimeField(
        auto_now=True
    )
    
    class Meta:
        ordering = ["-updated_at"]
        
class Message(models.Model):
    ROLE_CHOICES = [
        ("user","User"),
        ("assistant","Assistant"),
    ]
    
    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        related_name="messages"
    )
    
    role = models.CharField(
        max_length=20,
        choices=ROLE_CHOICES
    )
    
    content = models.TextField()
    
    created_at = models.DateTimeField(
        auto_now=True
    )
    
    class Meta:
        ordering = ["created_at"]
        
    def __str__(self):
        return f"{self.role}"-{self-Conversation.title}