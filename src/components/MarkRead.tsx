"use client";

import { useEffect } from "react";
import { markNotificationsRead } from "@/app/actions/notifications";

/** Marks notifications as read once the person has actually opened the list. */
export default function MarkRead({ unread }: { unread: number }) {
  useEffect(() => {
    if (unread > 0) void markNotificationsRead();
  }, [unread]);
  return null;
}
