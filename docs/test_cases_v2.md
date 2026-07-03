# v2 検証テストケース（5社手計算データ）

`__tests__/v2-calculator.test.ts` の「誤差±2%検証ハーネス」用データ。
計算式は `docs/spec_v2.md` 第2章の正式定義に完全準拠。単位はすべて **千円**。

現金及び預金・時価総額・純利益（実績）は各社とも2ソース以上（公式決算短信/有価証券報告書 + IR BANK + Yahoo!ファイナンス等）で数値を突き合わせ、一致（基準日株価の時刻差による自然な変動を除き差異なし）を確認済み。

---

## 会社1：金下建設（証券コード 1897）

```
決算期: 2025年12月期（連結）
出典: 決算短信〔日本基準〕（連結）2026年2月6日開示
      https://www.kaneshita.co.jp/file/d95affa6ff7f7acb60ccaffec8c9e87e.pdf

【財務データ（千円単位、原資料は百万円→×1,000で変換）】
cash_and_equivalents: 8,925,000       # 現金預金（BS本体）
securities_holdings: 600,000          # 有価証券（流動資産）
investment_securities: 8,378,000      # 投資有価証券
short_term_loans: 0                   # BS流動負債に科目なし
current_long_term_loans: 0            # 同上
current_bonds_payable: 0              # 同上
commercial_paper: 0                   # 同上
bonds_payable: 0                      # BS固定負債に科目なし
long_term_loans: 0                    # 同上（CF対有利子負債比率も「－」表記で無借金を裏付け）
minority_interests: 366,000
operating_income: 99,000
net_income_actual: 236,000
net_income_forecast: 200,000          # 2026年12月期会社予想

【時価総額（千円単位）】
market_cap: 12,600,045
# 発行済株式数3,806,660株 × 2026-07-02終値3,310円
# クロス検証: 金下建設公式決算短信 = IR BANK(https://irbank.net/E00133) で完全一致（現金・純利益）
#            時価総額はYahoo!ファイナンス速報値(2026-07-03朝, 3,275円+前日比△35円=3,310円)から逆算し
#            IR BANK記載の同日終値3,310円と一致確認済み

【期待値（spec_v2.md 2章の式による手計算）】
割安度 (discount_ratio): 1.391822   # (8,925,000+600,000+8,378,000-0-366,000)/12,600,045
実質的PER (real_per): 15.38         # (12,600,045+(0-9,525,000))/200,000 ※会社予想利益ベース
NOPAT: 68,674 * 1000 は使わない（参考値、当テストでは未検証）
```

---

## 会社2：三共生興（証券コード 8018）

```
決算期: 2026年3月期（連結、第89期）
出典: 有価証券報告書（EDINET提出日2026年6月18日、書類管理番号S100YBCW）
      https://f.irbank.net/pdf/E02534/ir/S100YBCW.pdf
      決算短信 https://www.sankyoseiko.co.jp/wp-content/uploads/2025/08/2026515tan4.pdf

【財務データ（千円単位、原資料は百万円→×1,000で変換）】
cash_and_equivalents: 10,786,000
securities_holdings: 999,000
investment_securities: 38,103,000
short_term_loans: 3,620,000
current_long_term_loans: 666,000
current_bonds_payable: 0             # BSに科目なし
commercial_paper: 0                  # BSに科目なし
bonds_payable: 0                     # BS本体・明細表いずれも社債残高なし
long_term_loans: 1,570,000
minority_interests: 362,000
operating_income: 750,000
net_income_actual: 2,069,000
net_income_forecast: 2,000,000       # 2027年3月期会社予想

【時価総額（千円単位）】
market_cap: 36,800,000
# 発行済株式数46,000,000株 × 2026-07-02終値800円
# クロス検証: 現金・純利益はEDINET有報/決算短信/IR BANKの3ソースで完全一致
#            時価総額はIR BANK(800円)・株探(818円)・Yahoo(816円)が基準時刻違いで差異があったが
#            816円/818円×46,000,000株の検算が一致し、株価変動が原因と特定。前日終値800円を採用

【期待値（spec_v2.md 2章の式による手計算）】
割安度 (discount_ratio): 1.186685   # (10,786,000+999,000+38,103,000-5,856,000-362,000)/36,800,000
実質的PER (real_per): 15.44         # (36,800,000+(5,856,000-11,785,000))/2,000,000 ※会社予想利益ベース
```

---

## 会社3：東京都競馬（証券コード 9672）

```
決算期: 2025年12月期（連結）
出典: 決算短信〔日本基準〕（連結）2026年2月13日開示
      https://finance-frontend-pc-dist.west.edge.storage-yahoo.jp/disclosure/20260213/20260212557697.pdf
      （原資料は単位：千円のため変換不要）

【財務データ（千円単位）】
cash_and_equivalents: 17,466,665
securities_holdings: 4,400,000
investment_securities: 2,665,683
short_term_loans: 16,600
current_long_term_loans: 1,700,000
current_bonds_payable: 10,000,000    # 前期固定負債の社債が当期に流動へ振替
commercial_paper: 0                  # BSに科目なし
bonds_payable: 0                     # 全額流動へ振替済みのため当期末は0
long_term_loans: 5,750,000
minority_interests: 141,233
operating_income: 15,414,135
net_income_actual: 10,461,646
net_income_forecast: 10,792,000      # 2026年12月期会社予想（サマリーの百万円表記から変換）

【時価総額（千円単位）】
market_cap: 134,526,451
# 発行済株式数28,084,854株（2026-01-30自己株式消却後）× 2026-07-02終値4,790円
# クロス検証: 現金及び預金はIR BANK(万円丸め)と一致、純利益は松井証券の決算ページと一致
#            時価総額はIR BANK時価総額ページとYahoo!ファイナンス株価履歴の終値4,790円で完全一致

【期待値（spec_v2.md 2章の式による手計算）】
割安度 (discount_ratio): 0.051476   # (17,466,665+4,400,000+2,665,683-17,466,600-141,233)/134,526,451
実質的PER (real_per): 12.06         # (134,526,451+(17,466,600-21,866,665))/10,792,000 ※会社予想利益ベース
```

---

## 会社4：新日本建設（証券コード 1879）

```
決算期: 2026年3月期（連結）
出典: 決算短信〔日本基準〕（連結）2026年5月12日開示
      https://www.shinnihon-c.co.jp/common/img/ir/library/2026/20260512_01.pdf

【財務データ（千円単位、原資料は百万円→×1,000で変換）】
cash_and_equivalents: 95,824,000     # 現金預金（BS本体）
securities_holdings: 0               # BS流動資産に「有価証券」科目なし
investment_securities: 1,972,000
short_term_loans: 0                  # 有利子負債6科目とも連結BSに科目自体が存在せず、無借金経営を確認
current_long_term_loans: 0
current_bonds_payable: 0
commercial_paper: 0
bonds_payable: 0
long_term_loans: 0
minority_interests: 0                # 純資産の部に「非支配株主持分」科目なし（株主資本＋その他包括利益累計額のみ）
operating_income: 20,405,000
net_income_actual: 15,224,000
net_income_forecast: 17,500,000      # 2027年3月期会社予想

【時価総額（千円単位）】
market_cap: 129,593,841
# 発行済株式数61,360,720株（自己株式含む）× 2026-07-02終値2,112円
# クロス検証: 現金及び預金・純利益ともIR BANK(BS専用ページ)と完全一致
#            （注意: IR BANKトップページは「現金及び現金同等物」＝CF計算書の期末残高＝548億円が
#             出るため、BS本体科目「現金及び預金」958億円とは別物。BS専用ページで再確認済み）
#            時価総額はYahoo!ファイナンス速報値(2,132円、前日比+20円→前日終値2,112円)を逆算し
#            IR BANK記載の2,112円と一致確認

【期待値（spec_v2.md 2章の式による手計算）】
割安度 (discount_ratio): 0.754625   # (95,824,000+0+1,972,000-0-0)/129,593,841
実質的PER (real_per): 1.93          # (129,593,841+(0-95,824,000))/17,500,000 ※会社予想利益ベース
```

---

## 会社5：岡谷鋼機（証券コード 7485）

```
決算期: 2026年2月期（連結、第90期）
出典: 有価証券報告書 https://www.okaya.co.jp/storage/reports/tzVmXHvgpMBgSShVmr7ZPho4WMyYNMIFz47To77N.pdf
      決算短信 https://www.okaya.co.jp/storage/reports/LkI4lZhrg75fIV9qIwuakgtZIX7UOPDukISpAKKV.pdf

【財務データ（千円単位、原資料は百万円→×1,000で変換）】
cash_and_equivalents: 23,467,000
securities_holdings: 0                # BS流動資産に「有価証券」科目なし
investment_securities: 321,926,000    # 政策保有株中心の投資有価証券
short_term_loans: 124,998,000         # BS本体は短期借入金1科目に統合表示
current_long_term_loans: 0            # 明細表では内訳を持つが本体科目に忠実に計上（合計は一致）
current_bonds_payable: 0              # 社債明細表に「該当事項なし」
commercial_paper: 0
bonds_payable: 0                      # 同上
long_term_loans: 36,032,000
minority_interests: 21,417,000
operating_income: 40,457,000
net_income_actual: 30,506,000
net_income_forecast: 28,000,000       # 2027年2月期会社予想

【時価総額（千円単位）】
market_cap: 187,984,800
# 発行済株式数38,880,000株（2026-06-01付1→2株分割後）× 2026-07-02終値4,835円
# クロス検証: 現金・純利益はEDINET有報・決算短信・IR BANKの3ソースで完全一致
#            時価総額はIR BANK(4,835円)とYahoo!ファイナンス(翌営業日15分ディレイ4,840円)で差異0.10%、
#            基準日株価の時刻差と特定。前日終値4,835円を採用

【期待値（spec_v2.md 2章の式による手計算）】
割安度 (discount_ratio): 0.866783   # (23,467,000+0+321,926,000-161,030,000-21,417,000)/187,984,800
実質的PER (real_per): 11.63         # (187,984,800+(161,030,000-23,467,000))/28,000,000 ※会社予想利益ベース
```

---

## 検証再実行コマンド

```bash
npx jest __tests__/v2-calculator.test.ts
```

全5社が割安度・実質的PERとも誤差±2%以内であることを確認済み（2026-07-03実施）。
