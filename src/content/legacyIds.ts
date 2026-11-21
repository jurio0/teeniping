/**
 * 저장에 이미 들어 있는 19개 캐릭터의 id와 대표 모습 id. **절대 바꾸지 않는다**(바꾸면 옛 저장의 친구가 사라진다).
 * 새 캐릭터는 한글 이름을 규칙으로 로마자로 바꿔 id를 만들고, 여기 있는 이름만 예외로 이 표를 따른다.
 */
export const LEGACY_IDS: Readonly<Record<string, string>> = {
  하츄핑: 'hachuping',
  라임핑: 'limeping',
  레몬핑: 'lemonping',
  체리핑: 'cherryping',
  뮤즈핑: 'museping',
  디바핑: 'divaping',
  낭낭핑: 'nangnangping',
  냐냥핑: 'nyanyangping',
  빠밤핑: 'ppabamping',
  시고르핑: 'sigoreuping',
  아리아핑: 'ariaping',
  아서핑: 'aseoping',
  앙앙핑: 'angangping',
  잉잉핑: 'ingingping',
  코디핑: 'kodiping',
  타카핑: 'takaping',
  티키핑: 'tikiping',
  팡팡핑: 'pangpangping',
  폴짝핑: 'poljjakping',
};

/** 기존 캐릭터의 대표 모습 id (7기 그림). 하츄핑만 -s7이고 나머지는 -main */
export const LEGACY_APPEARANCE_IDS: Readonly<Record<string, string>> = {
  hachuping: 'hachuping-s7',
  limeping: 'limeping-main',
  lemonping: 'lemonping-main',
  cherryping: 'cherryping-main',
  museping: 'museping-main',
  divaping: 'divaping-main',
  nangnangping: 'nangnangping-main',
  nyanyangping: 'nyanyangping-main',
  ppabamping: 'ppabamping-main',
  sigoreuping: 'sigoreuping-main',
  ariaping: 'ariaping-main',
  aseoping: 'aseoping-main',
  angangping: 'angangping-main',
  ingingping: 'ingingping-main',
  kodiping: 'kodiping-main',
  takaping: 'takaping-main',
  tikiping: 'tikiping-main',
  pangpangping: 'pangpangping-main',
  poljjakping: 'poljjakping-main',
};
