import background from "@/assets/images/bg/05.jpg";
import type { Cover } from "@/features/profile/services/profileCover";

export function profileCoverSrc(cover?: Cover | null) {
  return cover ? `data:image/jpeg;base64,${cover.image}` : background.src;
}

export function profileCoverStyle(cover?: Cover | null) {
  return {
    backgroundImage: `url(${profileCoverSrc(cover)})`,
    backgroundSize: "cover",
    backgroundPosition: cover ? `${cover.x}% ${cover.y}%` : "center",
  };
}
