import { INDEX_SECIDS } from "../lib/constants";
import type {
  DragonTigerItem,
  IndexSnapshot,
  IntradayPoint,
  IntradaySeries,
  KlineBar,
  LimitUpItem,
  QuoteSnapshot,
  StockSearchItem,
  ThemeInsight,
} from "../lib/types";

const SEARCH_TOKEN = "D43BF722C8E33BDC906FB84D85E326E8";
const KLINE_LIMIT = 60;

type TauriFetchResponse = {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
};

type EastMoneyListResponse<T> = {
  data?: {
    diff?: T[];
  };
};

type SearchResponse = {
  QuotationCodeTable?: {
    Data?: Array<{
      Code: string;
      Name: string;
      PinYin: string;
      QuoteID: string;
      SecurityTypeName: string;
      MarketType: string;
      Classify: string;
    }>;
  };
};

type QuoteRow = {
  f2: number;
  f3: number;
  f4: number;
  f5: number;
  f6: number;
  f7: number;
  f8: number;
  f12: string;
  f13: number;
  f14: string;
  f15: number;
  f16: number;
  f17: number;
  f18: number;
  f22: number;
  f100: string;
  f115: number;
};

type IndexRow = {
  f2: number;
  f3: number;
  f4: number;
  f12: string;
  f13: number;
  f14: string;
};

type LimitUpRow = {
  c: string;
  m: number;
  n: string;
  p: number;
  zdp: number;
  amount: number;
  hs: number;
  lbc: number;
  fbt: number;
  lbt: number;
  fund: number;
  zbc: number;
  hybk: string;
  zttj?: {
    days: number;
    ct: number;
  };
};

type LimitUpResponse = {
  data?: {
    qdate?: number;
    pool?: LimitUpRow[];
  };
};

type DragonTigerResponse = {
  result?: {
    data?: Array<{
      SECURITY_CODE: string;
      SECURITY_NAME_ABBR: string;
      TRADE_DATE: string;
      CLOSE_PRICE: number;
      CHANGE_RATE: number;
      BILLBOARD_NET_AMT: number;
      BILLBOARD_BUY_AMT: number;
      BILLBOARD_SELL_AMT: number;
      EXPLANATION: string;
    }>;
  };
};

type KlineResponse = {
  data?: {
    preKPrice?: number;
    klines?: string[];
  };
};

type TrendResponse = {
  data?: {
    preClose: number;
    trends?: string[];
  };
};

function isTauri() {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function buildProxyUrl(url: string) {
  return url
    .replace("https://searchapi.eastmoney.com", "/api/em-search")
    .replace("https://push2.eastmoney.com", "/api/em-push2")
    .replace("https://82.push2.eastmoney.com", "/api/em-push2-82")
    .replace("https://push2ex.eastmoney.com", "/api/em-push2ex")
    .replace("https://push2his.eastmoney.com", "/api/em-push2his")
    .replace("https://datacenter-web.eastmoney.com", "/api/em-datacenter");
}

async function fetchJson<T>(url: string): Promise<T> {
  if (isTauri()) {
    const { fetch } = await import("@tauri-apps/plugin-http");
    const response = (await fetch(url, {
      method: "GET",
    })) as TauriFetchResponse;

    if (!response.ok) {
      throw new Error(`请求失败: ${response.status}`);
    }

    return (await response.json()) as T;
  }

  const response = await fetch(buildProxyUrl(url));
  if (!response.ok) {
    throw new Error(`请求失败: ${response.status}`);
  }
  return (await response.json()) as T;
}

function parseClock(value: number) {
  if (!value) {
    return "--:--:--";
  }

  const raw = String(value).padStart(6, "0");
  return `${raw.slice(0, 2)}:${raw.slice(2, 4)}:${raw.slice(4, 6)}`;
}

function toQuoteSnapshot(row: QuoteRow): QuoteSnapshot {
  return {
    secid: `${row.f13}.${row.f12}`,
    symbol: row.f12,
    name: row.f14,
    price: row.f2,
    changePercent: row.f3,
    change: row.f4,
    amount: row.f6,
    turnover: row.f8,
    amplitude: row.f7,
    speed: row.f22,
    volume: row.f5,
    high: row.f15,
    low: row.f16,
    open: row.f17,
    preClose: row.f18,
    sector: row.f100,
    pe: row.f115,
  };
}

function toKlineBar(value: string): KlineBar {
  const [time, open, close, high, low, volume, amount, amplitude, changePercent, change, turnover] = value.split(",");
  return {
    time,
    open: Number(open),
    close: Number(close),
    high: Number(high),
    low: Number(low),
    volume: Number(volume),
    amount: Number(amount),
    amplitude: Number(amplitude),
    changePercent: Number(changePercent),
    change: Number(change),
    turnover: Number(turnover),
  };
}

function toIntradayPoint(value: string): IntradayPoint {
  const [time, open, price, high, low, volume, amount, avgPrice] = value.split(",");
  return {
    time,
    open: Number(open),
    price: Number(price),
    high: Number(high),
    low: Number(low),
    volume: Number(volume),
    amount: Number(amount),
    avgPrice: Number(avgPrice),
  };
}

function buildThemes(limitUps: LimitUpItem[]): ThemeInsight[] {
  const groups = new Map<
    string,
    {
      boardCount: number;
      totalSealedFund: number;
      leaders: Array<{ name: string; boardCount: number; sealedFund: number }>;
    }
  >();

  for (const item of limitUps) {
    const key = item.sector || "未归类";
    const current = groups.get(key) ?? {
      boardCount: 0,
      totalSealedFund: 0,
      leaders: [],
    };

    current.boardCount += 1;
    current.totalSealedFund += item.sealedFund;
    current.leaders.push({
      name: item.name,
      boardCount: item.boardCount,
      sealedFund: item.sealedFund,
    });

    groups.set(key, current);
  }

  return [...groups.entries()]
    .map(([name, value]) => {
      const leaders = value.leaders
        .sort(
          (left, right) =>
            right.boardCount - left.boardCount ||
            right.sealedFund - left.sealedFund,
        )
        .slice(0, 3)
        .map((entry) => entry.name);

      const strengthScore =
        value.boardCount * 15 + Math.min(value.totalSealedFund / 1_0000_0000, 20);

      return {
        name,
        boardCount: value.boardCount,
        totalSealedFund: value.totalSealedFund,
        strengthScore,
        leaders,
        note: `${value.boardCount} 只涨停，龙头 ${leaders.join(" / ") || "暂无"}`,
      };
    })
    .sort(
      (left, right) =>
        right.strengthScore - left.strengthScore ||
        right.totalSealedFund - left.totalSealedFund,
    )
    .slice(0, 6);
}

function formatTradeDate(value: string) {
  return value.slice(0, 10);
}

export async function searchStocks(query: string): Promise<StockSearchItem[]> {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) {
    return [];
  }

  const url =
    `https://searchapi.eastmoney.com/api/suggest/get?input=${encodeURIComponent(
      trimmedQuery,
    )}&count=10&type=14&token=${SEARCH_TOKEN}`;
  const response = await fetchJson<SearchResponse>(url);
  const rows = response.QuotationCodeTable?.Data ?? [];

  return rows
    .filter((item) => item.Classify === "AStock")
    .slice(0, 8)
    .map((item) => ({
      secid: item.QuoteID,
      symbol: item.Code,
      name: item.Name,
      marketName: item.SecurityTypeName,
      marketCode: item.MarketType,
      pinyin: item.PinYin,
    }));
}

export async function getWatchlistQuotes(secids: string[]) {
  if (secids.length === 0) {
    return [] as QuoteSnapshot[];
  }

  const fields =
    "f2,f3,f4,f5,f6,f7,f8,f12,f13,f14,f15,f16,f17,f18,f22,f100,f115";
  const url =
    `https://push2.eastmoney.com/api/qt/ulist.np/get?fltt=2&invt=2&fields=${fields}&secids=${secids.join(",")}`;
  const response = await fetchJson<EastMoneyListResponse<QuoteRow>>(url);
  return (response.data?.diff ?? []).map(toQuoteSnapshot);
}

export async function getDailyKline(secid: string) {
  const fields2 = "f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61";
  const url =
    `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}&fields1=f1,f2,f3,f4,f5,f6&fields2=${fields2}&klt=101&fqt=1&lmt=${KLINE_LIMIT}&end=20500101&iscca=1`;
  const response = await fetchJson<KlineResponse>(url);
  return (response.data?.klines ?? []).map(toKlineBar);
}

export async function getIntradayTrend(secid: string): Promise<IntradaySeries> {
  const fields2 = "f51,f52,f53,f54,f55,f56,f57,f58";
  const url =
    `https://push2his.eastmoney.com/api/qt/stock/trends2/get?secid=${secid}&fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=${fields2}&ndays=1&iscr=0&iscca=1`;
  const response = await fetchJson<TrendResponse>(url);

  return {
    preClose: response.data?.preClose ?? 0,
    points: (response.data?.trends ?? []).map(toIntradayPoint),
  };
}

export async function getMarketOverview() {
  const fields = "f2,f3,f4,f12,f13,f14";
  const url =
    `https://push2.eastmoney.com/api/qt/ulist.np/get?fltt=2&invt=2&fields=${fields}&secids=${INDEX_SECIDS.join(",")}`;
  const response = await fetchJson<EastMoneyListResponse<IndexRow>>(url);
  return (response.data?.diff ?? []).map<IndexSnapshot>((row) => ({
    secid: `${row.f13}.${row.f12}`,
    symbol: row.f12,
    name: row.f14,
    price: row.f2,
    change: row.f4,
    changePercent: row.f3,
  }));
}

export async function getLimitUpFocus() {
  const today = new Date();
  const dayKey = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(
    2,
    "0",
  )}${String(today.getDate()).padStart(2, "0")}`;
  const url =
    `https://push2ex.eastmoney.com/getTopicZTPool?ut=7eea3edcaed734bea9cbfc24409ed989&dpt=wz.ztzt&Pageindex=0&pagesize=30&sort=fund:desc&date=${dayKey}`;
  const response = await fetchJson<LimitUpResponse>(url);

  return (response.data?.pool ?? []).map<LimitUpItem>((row) => ({
    secid: `${row.m}.${row.c}`,
    symbol: row.c,
    name: row.n,
    price: row.p / 1000,
    changePercent: row.zdp,
    amount: row.amount,
    turnover: row.hs,
    sector: row.hybk || "未归类",
    boardCount: row.lbc,
    streakLabel: row.zttj ? `${row.zttj.days}天${row.zttj.ct}板` : `${row.lbc}连板`,
    firstBoardTime: parseClock(row.fbt),
    lastBoardTime: parseClock(row.lbt),
    openBoardCount: row.zbc,
    sealedFund: row.fund,
  }));
}

export async function getDragonTigerBoard() {
  const params = new URLSearchParams({
    sortColumns: "BILLBOARD_NET_AMT,TRADE_DATE,SECURITY_CODE",
    sortTypes: "-1,-1,1",
    pageSize: "20",
    pageNumber: "1",
    reportName: "RPT_DAILYBILLBOARD_DETAILS",
    columns:
      "SECURITY_CODE,SECURITY_NAME_ABBR,TRADE_DATE,CLOSE_PRICE,CHANGE_RATE,BILLBOARD_NET_AMT,BILLBOARD_BUY_AMT,BILLBOARD_SELL_AMT,EXPLANATION",
    source: "WEB",
    client: "WEB",
  });
  const url = `https://datacenter-web.eastmoney.com/api/data/v1/get?${params.toString()}`;
  const response = await fetchJson<DragonTigerResponse>(url);

  return (response.result?.data ?? [])
    .map<DragonTigerItem>((row) => ({
      secid: `1.${row.SECURITY_CODE}`,
      symbol: row.SECURITY_CODE,
      name: row.SECURITY_NAME_ABBR,
      tradeDate: formatTradeDate(row.TRADE_DATE),
      closePrice: row.CLOSE_PRICE,
      changePercent: row.CHANGE_RATE,
      netAmount: row.BILLBOARD_NET_AMT,
      buyAmount: row.BILLBOARD_BUY_AMT,
      sellAmount: row.BILLBOARD_SELL_AMT,
      reason: row.EXPLANATION,
    }))
    .sort((left, right) => right.netAmount - left.netAmount)
    .slice(0, 8);
}

export async function getInsightBundle() {
  const [limitUps, dragonTiger] = await Promise.all([
    getLimitUpFocus(),
    getDragonTigerBoard(),
  ]);

  return {
    limitUps,
    dragonTiger,
    themes: buildThemes(limitUps),
  };
}