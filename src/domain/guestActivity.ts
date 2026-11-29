export type GuestConsent = 'unset'|'yes'|'no';
export type GuestActivity = {
  available: boolean;
  consent: GuestConsent;
  choose: (consent: 'yes'|'no') => void;
  record: (event: 'stage_start'|'stage_complete', stage: string) => void;
};
export function useGuestActivity(_enabled: boolean): GuestActivity {
  return {available:false,consent:'no',choose:()=>{},record:()=>{}};
}
