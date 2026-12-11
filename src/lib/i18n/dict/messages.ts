/** Surface strings — see dict/common.ts for the fragment convention. */

export const en = {
  "messages.live": "● Live",
  "messages.newMessagePlaceholder": "New message — search people…",
  "messages.backToConversations": "Back to conversations",
  "messages.chat": "Chat",
  "messages.selectConversation": "Select a conversation to start chatting.",
  "messages.loadingMessages": "Loading messages…",
  "messages.reportPrompt": "Why are you reporting this message?",
  "messages.someone": "Someone",
  "messages.noConversations":
    "No conversations yet. Start one from a friend's profile.",
  "messages.unknownUser": "Unknown user",
  "messages.user": "User",
  "messages.imagePreview": "📷 Image",
  "messages.noMessagesYet": "No messages yet",
  "messages.noMessagesSayHello": "No messages yet — say hello!",
  "messages.deletedMessage": "This message was deleted",
  "messages.sharedImageAlt": "Shared image",
  "messages.seen": "✓✓ Seen",
  "messages.delivered": "✓✓ Delivered",
  "messages.sent": "✓ Sent",
  "messages.report": "Report",
  "messages.writePlaceholder": "Write a message…",
  "messages.imageUrlPlaceholder":
    "Image URL (upload via the feed storage helper, then paste the link here)",
  "messages.attachImage": "Attach an image by URL",
  "messages.typingOne": "{name} is typing…",
  "messages.typingOther": "{names} are typing…",
} as const;

export const fr: Record<keyof typeof en, string> = {
  "messages.live": "● En direct",
  "messages.newMessagePlaceholder": "Nouveau message — recherche des personnes…",
  "messages.backToConversations": "Retour aux conversations",
  "messages.chat": "Discussion",
  "messages.selectConversation":
    "Choisis une conversation pour commencer à discuter.",
  "messages.loadingMessages": "Chargement des messages…",
  "messages.reportPrompt": "Pourquoi signales-tu ce message ?",
  "messages.someone": "Quelqu'un",
  "messages.noConversations":
    "Aucune conversation pour le moment. Commence-en une depuis le profil d'un ami.",
  "messages.unknownUser": "Utilisateur inconnu",
  "messages.user": "Utilisateur",
  "messages.imagePreview": "📷 Image",
  "messages.noMessagesYet": "Aucun message pour le moment",
  "messages.noMessagesSayHello":
    "Aucun message pour le moment — dis bonjour !",
  "messages.deletedMessage": "Ce message a été supprimé",
  "messages.sharedImageAlt": "Image partagée",
  "messages.seen": "✓✓ Vu",
  "messages.delivered": "✓✓ Livré",
  "messages.sent": "✓ Envoyé",
  "messages.report": "Signaler",
  "messages.writePlaceholder": "Écris un message…",
  "messages.imageUrlPlaceholder":
    "URL de l'image (envoie-la via l'outil de stockage du fil, puis colle le lien ici)",
  "messages.attachImage": "Joindre une image par URL",
  "messages.typingOne": "{name} est en train d'écrire…",
  "messages.typingOther": "{names} sont en train d'écrire…",
};

export const ar: Record<keyof typeof en, string> = {
  "messages.live": "● مباشر",
  "messages.newMessagePlaceholder": "رسالة جديدة — ابحث عن أشخاص…",
  "messages.backToConversations": "العودة إلى المحادثات",
  "messages.chat": "محادثة",
  "messages.selectConversation": "اختر محادثة لبدء الدردشة.",
  "messages.loadingMessages": "جارٍ تحميل الرسائل…",
  "messages.reportPrompt": "لماذا تُبلّغ عن هذه الرسالة؟",
  "messages.someone": "شخص ما",
  "messages.noConversations":
    "لا توجد محادثات بعد. ابدأ واحدة من ملف صديق.",
  "messages.unknownUser": "مستخدم غير معروف",
  "messages.user": "مستخدم",
  "messages.imagePreview": "📷 صورة",
  "messages.noMessagesYet": "لا توجد رسائل بعد",
  "messages.noMessagesSayHello": "لا توجد رسائل بعد — قل مرحبًا!",
  "messages.deletedMessage": "تم حذف هذه الرسالة",
  "messages.sharedImageAlt": "صورة مشتركة",
  "messages.seen": "✓✓ تمت المشاهدة",
  "messages.delivered": "✓✓ تم التسليم",
  "messages.sent": "✓ تم الإرسال",
  "messages.report": "إبلاغ",
  "messages.writePlaceholder": "اكتب رسالة…",
  "messages.imageUrlPlaceholder":
    "رابط الصورة (ارفعها عبر أداة تخزين المنشورات ثم الصق الرابط هنا)",
  "messages.attachImage": "إرفاق صورة عبر رابط",
  "messages.typingOne": "{name} يكتب الآن…",
  "messages.typingOther": "{names} يكتبون الآن…",
};
