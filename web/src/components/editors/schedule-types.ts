export type Schedule = {
  _id?: string;
  name: string;
  group: string;
  message: string;
  cron: string[];
  enabled: boolean;
};

export type SchedulePayload = { items: Schedule[] };

export const EMPTY_SCHEDULE: Schedule = {
  name: "",
  group: "",
  message: "",
  cron: [],
  enabled: true,
};
