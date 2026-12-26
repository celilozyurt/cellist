/** Listedeki bir film ya da dizi */
export interface Title {
  /** IMDb numarası gelene kadar kısa bir ad; içe aktarmadan sonra tt1234567 olacak */
  id: string;
  /** Türkçe ad */
  name: string;
  /** Orijinal ad (Türkçe adla aynıysa boş) */
  original: string;
  kind: 'film' | 'dizi';
  year: number;
  genres: string[];
  /** IMDb puanı */
  imdb: number | null;
  /** Benim puanım, 1-10. İzlenmemişse null */
  mine: number | null;
  /** Puan verdiğim gün (YYYY-AA-GG) */
  ratedAt: string;
  note: string;
  /** izlendi: İzlediklerim, izlenecek: İzleyeceklerim */
  status: 'izlendi' | 'izlenecek';
  /** Gerçek afiş gelene kadar çizilen afişin zemini, şekil rengi ve şekli (SVG, 200x300) */
  art: { bg: string; fg: string; svg: string };
}
