import type { Question } from "../types";

export const templates: Record<string, [string, Question["type"]]> = {
  "About Yourself": ["What small thing makes you feel most like yourself?", "short"],
  Friendship: ["Which memory of us would you save in a time capsule?", "long"],
  "Favourite Things": ["What's a song you never skip?", "short"],
  "Childhood Memories": ["What did a perfect afternoon look like when you were a kid?", "long"],
  "Life Experiences": ["When did you surprise yourself in a good way?", "long"],
  "Dreams and Goals": ["What dream would you love a friend to cheer you on for?", "long"],
  "Career and Professional Growth": ["What skill would you love to learn next?", "short"],
  "Personal Development": ["Which habit has helped you feel more grounded?", "short"],
  "Advice and Feedback": ["What's one way I can show up better as a friend?", "long"],
  "Fun and Interesting Questions": ["On a scale from 1 to 5, how spontaneous are you?", "rating"],
};
