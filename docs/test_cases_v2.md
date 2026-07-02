# v2 検証テストケース（5社手計算データ）

このファイルは `__tests__/v2-calculator.test.ts` の「誤差±2%検証ハーネス」用データです。
書籍掲載の計算例または有価証券報告書の実数値を5社分記入してください。

## 記入方法

各社について以下を埋めてください（単位：千円）。
計算式は `docs/spec_v2.md` 第2章を参照。

---

## 会社1（例：書籍掲載の「新日本建設」相当）

```
銘柄コード: ____
会社名: ____
決算期: ____

【財務データ（千円単位）】
cash_and_equivalents: ________
securities_holdings: ________
investment_securities: ________
short_term_loans: ________
current_long_term_loans: ________
current_bonds_payable: ________
commercial_paper: ________
bonds_payable: ________
long_term_loans: ________
minority_interests: ________
operating_income: ________
net_income_actual: ________
net_income_forecast: ________

【時価総額（千円単位）】
market_cap: ________

【期待値（書籍またはExcelで手計算した結果）】
割安度 (discount_ratio): ________
実質的PER (real_per): ________
NOPAT: ________
```

---

## 会社2

```
（同上フォーマットで記入）
```

---

## 会社3

```
（同上フォーマットで記入）
```

---

## 会社4

```
（同上フォーマットで記入）
```

---

## 会社5

```
（同上フォーマットで記入）
```

---

## 検証再実行コマンド

```bash
# データ記入後に実行
npm test -- --testPathPattern="v2-calculator"
```

データを記入して上記コマンドを実行し、全件±2%以内であることを確認してください。
