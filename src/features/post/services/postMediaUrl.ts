export const postMediaUrl = (path: string): string => {
  if (/^(?:https?:)?\/\//i.test(path)) return path;

  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "";
  const mediaBase = apiUrl.replace(/\/api\/?$/i, "").replace(/\/$/, "");
  return `${mediaBase}/${path.replace(/^\/+/, "")}`;
};
