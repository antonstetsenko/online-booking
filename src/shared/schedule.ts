export const SLOT_MINUTES = 60;
export const DAYS_AHEAD = 14;
export const MAX_CAPACITY = 100;

export const TIME_ZONES = {
  'Europe/Kaliningrad': 'Калининград (UTC+2)',
  'Europe/Moscow': 'Москва (UTC+3)',
  'Europe/Samara': 'Самара (UTC+4)',
  'Asia/Yekaterinburg': 'Екатеринбург (UTC+5)',
  'Asia/Omsk': 'Омск (UTC+6)',
  'Asia/Krasnoyarsk': 'Красноярск (UTC+7)',
  'Asia/Irkutsk': 'Иркутск (UTC+8)',
  'Asia/Yakutsk': 'Якутск (UTC+9)',
  'Asia/Vladivostok': 'Владивосток (UTC+10)',
  'Asia/Magadan': 'Магадан (UTC+11)',
  'Asia/Kamchatka': 'Камчатка (UTC+12)',
} as const;

export type TimeZone = keyof typeof TIME_ZONES;

export interface Schedule {
  /** Дни недели: 1 — понедельник, 7 — воскресенье. */
  days: number[];
  startHour: number;
  endHour: number;
  /** Сколько клиентов помещается в слот. 1 — индивидуальный формат, больше — групповой. */
  capacity: number;
  timeZone: TimeZone;
}

/** С этими значениями открывается экран настройки, админ меняет только нужное. */
export const DEFAULT_SCHEDULE: Schedule = {
  days: [1, 2, 3, 4, 5],
  startHour: 10,
  endHour: 19,
  capacity: 1,
  timeZone: 'Europe/Moscow',
};
