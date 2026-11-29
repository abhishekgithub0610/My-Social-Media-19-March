import Image from "next/image";
import { BsImage } from "react-icons/bs";
import styles from "./blogs.module.css";

export default function BlogCover({ src, wide = false }: { src?: string; wide?: boolean }) {
  return (
    <div className={`${styles.cover} ${wide ? styles.wideCover : ""}`}>
      {src ? (
        <Image src={src} alt="" fill sizes={wide ? "(min-width: 992px) 750px, 100vw" : "(min-width: 992px) 232px, 33vw"} unoptimized />
      ) : (
        <BsImage className="text-secondary" size={26} aria-hidden="true" />
      )}
    </div>
  );
}
