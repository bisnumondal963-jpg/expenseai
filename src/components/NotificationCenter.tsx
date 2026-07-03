import React from "react";
import { WorkspaceNotification } from "../types";
import { Bell, Sparkles, Edit, Trash2, Calendar } from "lucide-react";

interface NotificationCenterProps {
  notifications: WorkspaceNotification[];
}

export default function NotificationCenter({ notifications }: NotificationCenterProps) {
  
  const getIcon = (type: string) => {
    switch (type) {
      case "edit":
        return <Edit className="w-3.5 h-3.5 text-blue-600" />;
      case "delete":
        return <Trash2 className="w-3.5 h-3.5 text-red-600" />;
      default:
        return <Sparkles className="w-3.5 h-3.5 text-emerald-600" />;
    }
  };

  const getBgColor = (type: string) => {
    switch (type) {
      case "edit":
        return "bg-blue-50 border-blue-100";
      case "delete":
        return "bg-red-50 border-red-100";
      default:
        return "bg-emerald-50 border-emerald-100";
    }
  };

  // Convert firebase timestamp or regular Date
  const formatTime = (createdAt: any) => {
    if (!createdAt) return "Just now";
    let dateObj: Date;
    if (createdAt.seconds) {
      dateObj = new Date(createdAt.seconds * 1000);
    } else {
      dateObj = new Date(createdAt);
    }
    return dateObj.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + " - " + dateObj.toLocaleDateString([], { month: "short", day: "numeric" });
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm space-y-4 font-sans">
      <div className="flex items-center space-x-2 text-slate-800 pb-2 border-b border-slate-100">
        <Bell className="w-4 h-4 text-emerald-600" />
        <span className="text-xs font-bold uppercase tracking-wider">Workspace Activity Log</span>
      </div>

      <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
        {notifications.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs font-medium">
            No workspace activities logged yet.
          </div>
        ) : (
          notifications.map((notif) => (
            <div key={notif.id} className={`p-3.5 border rounded-2xl flex gap-3 items-start transition ${getBgColor(notif.type)}`}>
              <div className="p-1.5 rounded-lg bg-white shadow-sm flex-shrink-0">
                {getIcon(notif.type)}
              </div>
              <div className="space-y-1">
                <p className="text-xs text-slate-700 leading-normal">{notif.message}</p>
                <div className="flex items-center space-x-1 text-[9px] text-slate-400">
                  <Calendar className="w-3 h-3" />
                  <span>{formatTime(notif.createdAt)}</span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
