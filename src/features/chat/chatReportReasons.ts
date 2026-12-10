import { ReportReason } from "@/features/post/services/postApi";

export const chatReportReasons = [
  [ReportReason.Spam, "Spam"], [ReportReason.Harassment, "Harassment"],
  [ReportReason.HateSpeech, "Hate speech"], [ReportReason.Violence, "Violence"],
  [ReportReason.SexualContent, "Sexual content"], [ReportReason.Misinformation, "Misinformation"],
  [ReportReason.Other, "Other"],
] as const;
