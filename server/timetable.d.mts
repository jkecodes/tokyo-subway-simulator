export interface LocalTrip{number:string;type:string;indices:number[];times:number[];destination:string}
export function localSchedule(day:string):Record<string,{trips:LocalTrip[];basis:'timetable'|'pattern'}>
export function serviceClock(ms:number):{day:string;date:string;seconds:number}
