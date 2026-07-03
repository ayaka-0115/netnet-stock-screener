// TDnet適時開示のキーワード分類
// 仕様: spec_v3.md 軸E

export type CatalystType =
  | 'buyback'            // 自己株式取得
  | 'dividend_increase'  // 増配
  | 'shareholder_return' // 株主還元方針・資本コスト意識
  | 'defense_abolish'    // 買収防衛策廃止
  | null

export interface KeywordDict {
  buyback: string[]
  dividend_increase: string[]
  shareholder_return: string[]
  defense_abolish: string[]
}

export const DEFAULT_KEYWORD_DICT: KeywordDict = {
  buyback: [
    '自己株式取得',
    '自己株式の取得',
    '自己株式の買い付け',
    '自己株の取得',
    '自社株買い',
    '自社株式の取得',
  ],
  dividend_increase: [
    '増配',
    '配当増額',
    '配当予想の修正',
    '期末配当の増額',
    '特別配当',
    '記念配当',
    '1株当たり配当金の増額',
  ],
  shareholder_return: [
    '株主還元',
    '資本コスト',
    '株価を意識した経営',
    '株主価値向上',
    'PBR改善',
    '資本政策',
    '中期経営計画',
    '株主還元方針',
  ],
  defense_abolish: [
    '買収防衛策の廃止',
    '買収防衛策を廃止',
    '対応方針（買収防衛策）の廃止',
    '敵対的買収に対する防衛策の廃止',
    '株式の大規模買付行為への対応方針の廃止',
  ],
}

export function classifyDisclosure(
  title: string,
  dict: KeywordDict = DEFAULT_KEYWORD_DICT
): CatalystType {
  const lower = title

  if (dict.defense_abolish.some((kw) => lower.includes(kw))) return 'defense_abolish'
  if (dict.buyback.some((kw) => lower.includes(kw))) return 'buyback'
  if (dict.dividend_increase.some((kw) => lower.includes(kw))) return 'dividend_increase'
  if (dict.shareholder_return.some((kw) => lower.includes(kw))) return 'shareholder_return'

  return null
}

export const CATALYST_TYPE_LABELS: Record<NonNullable<CatalystType>, string> = {
  buyback: '自社株買い',
  dividend_increase: '増配',
  shareholder_return: '株主還元方針',
  defense_abolish: '防衛策廃止',
}
