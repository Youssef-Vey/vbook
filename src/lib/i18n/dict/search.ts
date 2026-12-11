/** Surface strings — see dict/common.ts for the fragment convention. */

export const en = {
  "search.placeholder": "Search people, posts, groups…",
  "search.people": "People",
  "search.posts": "Posts",
  "search.hint": "Try a classmate's name, a word from a post, or a group name.",
  "search.noPeople": "No people found for “{query}”.",
  "search.noPosts": "No posts found for “{query}”.",
  "search.noGroups": "No groups found for “{query}”.",
  "search.loadMore": "Load more",
} as const;

export const fr: Record<keyof typeof en, string> = {
  "search.placeholder": "Rechercher des personnes, publications, groupes…",
  "search.people": "Personnes",
  "search.posts": "Publications",
  "search.hint":
    "Essaie le nom d'un camarade de classe, un mot d'une publication ou un nom de groupe.",
  "search.noPeople": "Aucune personne trouvée pour « {query} ».",
  "search.noPosts": "Aucune publication trouvée pour « {query} ».",
  "search.noGroups": "Aucun groupe trouvé pour « {query} ».",
  "search.loadMore": "Charger plus",
};

export const ar: Record<keyof typeof en, string> = {
  "search.placeholder": "ابحث عن أشخاص ومنشورات ومجموعات…",
  "search.people": "الأشخاص",
  "search.posts": "المنشورات",
  "search.hint": "جرّب اسم زميل في الصف، أو كلمة من منشور، أو اسم مجموعة.",
  "search.noPeople": "لم يتم العثور على أشخاص لـ«{query}».",
  "search.noPosts": "لم يتم العثور على منشورات لـ«{query}».",
  "search.noGroups": "لم يتم العثور على مجموعات لـ«{query}».",
  "search.loadMore": "تحميل المزيد",
};
