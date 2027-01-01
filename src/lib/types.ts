/** Katalogdaki bir film ya da dizi. Kişiden bağımsızdır. */
export interface Title {
  /** IMDb numarası, örn. tt0816692 */
  id: string;
  name: string;
  /** Diğer adı (Türkçe adla aynıysa boş) */
  original: string;
  kind: 'film' | 'dizi';
  year: number;
  genres: string[];
  imdb: number | null;
  votes: number | null;
  /** TMDB'deki afişin yolu (/abc.jpg). Resim bizde durmaz, TMDB'den gösterilir. Boşsa afiş çizilir. */
  poster: string;
  /** Yapım ülkeleri (TR, US). Sadece En İyiler sayfasındaki yapımlarda bulunur. */
  countries?: string[];
}

export type Status = 'izlendi' | 'izlenecek';

/** Bir kişinin listesindeki kayıt */
export interface Entry {
  userId: string;
  titleId: string;
  status: Status;
  /** 1-10. İzlenmiş ama puanlanmamışsa null */
  rating: number | null;
  /** YYYY-AA-GG */
  ratedAt: string;
}

export interface Member { userId: string; name: string; isAdmin: boolean }

/** Ekranda gösterilen satır: film + listesi açık olan kişinin kaydı + Cellist puanı */
export interface Item { t: Title; e?: Entry; cellist: number | null; rank?: number; /** Listeye ekleyen ya da öneren kişi */ by?: string; /** Listeye eklendiği an */ at?: string }
