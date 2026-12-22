## 1.1 View the leaderboard

1. Open **Performance** and select **Leaderboard**.
2. Read the rank on the left of each card and the score on the right.

The leaderboard uses all recorded days. On desktop, the top three cards share a centred podium, with first place in the middle. On phones, everyone appears in the same vertical list. The sort icon shows that the order is fixed. Search and filters are unavailable.

## 1.2 Daily points

At midnight in Asia/Kolkata, the app grades the previous day using the same rules as the **Analyze** report. It saves one number per employee per day: the points for that day's grade.

| Grade | Points | Counts as |
| :---: | -----: | --------: |
|  A+   |     10 |     1 day |
|  A−   |      9 |    2 days |
|  B+   |      8 |    3 days |
|  B−   |      7 |    4 days |
|  C+   |      6 |    5 days |
|  C−   |      5 |    6 days |
|  D+   |      4 |    7 days |
|  D−   |      3 |    8 days |
|  E+   |      2 |    9 days |
|  E−   |      1 |   10 days |

Running the job again replaces that day's points. An open leaderboard refreshes automatically once the scores are saved.

Only the last **3 months** count. Each night the app deletes points older than that, so an old bad day stops counting after 3 months.

## 1.3 How the score is calculated

A lower grade counts as more days, so one bad day pulls the score down hard. Many good days are needed to win it back, much like a missed payment on a credit score. An A+ day counts once and carries no punishment.

Every employee also starts with ten neutral days worth **5** points, each counted once. This keeps a new employee in the middle and stops one lucky day from reaching the top.

```
weight = 11 − points
score  = 1,00,000 × (sum of points × weight + 50) ÷ (sum of weights + 10)
```

The score always stays between **1,00,000** and **10,00,000**. It is never negative. An employee with no ranked days scores **5,00,000**.

| Record                     |    Score |
| -------------------------- | -------: |
| No ranked days             | 5,00,000 |
| 30 days of A+              | 8,75,000 |
| 29 days of A+ and 1 of E−  | 7,14,286 |
| 27 days of A+ and 3 of E−  | 5,22,388 |
| 1 day of E−, then 60 of A+ | 8,25,000 |

Take 29 days of A+ and 1 day of E−:

- Points × weight: 29 × 10 × 1 + 1 × 1 × 10 + 50 = **350**
- Weights: 29 × 1 + 1 × 10 + 10 = **49**
- Score: 1,00,000 × 350 ÷ 49 = 7,14,285.71, shown as **7,14,286**

The same 30 days, all A+, score 1,00,000 × 350 ÷ 40 = **8,75,000**.

## 1.4 Ranks

Ranking uses the score before rounding, so two cards can display the same number while showing different ranks. Equal scores before rounding share a rank. The next distinct score gets the next consecutive rank, such as **#3, #3, #4**.

Deactivated employees leave the list and stop earning points. Their points from the last 3 months count again when they are reactivated.
