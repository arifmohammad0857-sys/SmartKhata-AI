import json
import math
import sys
from datetime import datetime, timedelta


def solve_linear_system(a, b):
    """Solve A x = b using Gaussian elimination with partial pivoting."""
    n = len(b)
    aug = [row[:] + [b[i]] for i, row in enumerate(a)]

    for col in range(n):
        pivot_row = max(range(col, n), key=lambda r: abs(aug[r][col]))
        aug[col], aug[pivot_row] = aug[pivot_row], aug[col]
        pivot = aug[col][col]
        if abs(pivot) < 1e-12:
            continue
        for j in range(col, n + 1):
            aug[col][j] /= pivot
        for r in range(n):
            if r != col and abs(aug[r][col]) > 1e-12:
                factor = aug[r][col]
                for j in range(col, n + 1):
                    aug[r][j] -= factor * aug[col][j]

    return [aug[i][n] for i in range(n)]


def build_features(t_index, total_days, dow):
    scale = max(total_days, 1)
    t_norm = t_index / scale
    angle1 = 2.0 * math.pi * dow / 7.0
    angle2 = 4.0 * math.pi * dow / 7.0
    return [
        1.0,
        t_norm,
        math.sin(angle1),
        math.cos(angle1),
        math.sin(angle2),
        math.cos(angle2),
    ]


def fit_ridge_pure(x_rows, y_vals, alpha=1.5):
    p = len(x_rows[0])
    xtx = [[0.0] * p for _ in range(p)]
    xty = [0.0] * p

    for row, y in zip(x_rows, y_vals):
        for i in range(p):
            xty[i] += row[i] * y
            for j in range(p):
                xtx[i][j] += row[i] * row[j]

    # Do not regularize intercept (index 0)
    for i in range(1, p):
        xtx[i][i] += alpha

    return solve_linear_system(xtx, xty)


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def main():
    raw = sys.stdin.read()
    payload = json.loads(raw or "{}")
    daily_sales = payload.get("dailySales", [])
    horizon_days = int(payload.get("horizonDays", 14))
    horizon_days = max(7, min(30, horizon_days))

    # Aggregate amounts by valid YYYY-MM-DD date
    by_date = {}
    for item in daily_sales:
        d_str = str(item.get("date", "")).strip()
        amt = float(item.get("amount", 0.0))
        if not d_str or amt < 0:
            continue
        try:
            datetime.strptime(d_str, "%Y-%m-%d")
        except ValueError:
            continue
        by_date[d_str] = by_date.get(d_str, 0.0) + amt

    active_days = len([v for v in by_date.values() if v > 0])
    if active_days < 7:
        print(
            json.dumps(
                {
                    "status": "insufficient_data",
                    "message": (
                        f"Only {active_days} day(s) of recorded sales transactions found. "
                        "SmartKhata AI requires at least 7 distinct days of sales history to train "
                        "a statistically meaningful Ridge regression forecast."
                    ),
                    "currentDays": active_days,
                    "minRequiredDays": 7,
                }
            )
        )
        return

    sorted_dates = sorted(by_date.keys())
    start_dt = datetime.strptime(sorted_dates[0], "%Y-%m-%d")
    end_dt = datetime.strptime(sorted_dates[-1], "%Y-%m-%d")
    span_days = (end_dt - start_dt).days + 1

    # Cap training window to most recent 180 calendar days for responsiveness
    if span_days > 180:
        start_dt = end_dt - timedelta(days=179)
        span_days = 180

    calendar_dates = []
    y_vals = []
    for offset in range(span_days):
        dt = start_dt + timedelta(days=offset)
        ds = dt.strftime("%Y-%m-%d")
        calendar_dates.append(dt)
        y_vals.append(by_date.get(ds, 0.0))

    n = len(calendar_dates)
    x_rows = [build_features(i, n, dt.weekday()) for i, dt in enumerate(calendar_dates)]

    use_sklearn = False
    model_name = "Python Ridge Time-Series Regression (Fourier Seasonality)"
    preds = []

    try:
        from sklearn.linear_model import Ridge  # type: ignore

        model = Ridge(alpha=1.5)
        # Drop intercept column since sklearn Ridge fits intercept
        x_no_bias = [r[1:] for r in x_rows]
        model.fit(x_no_bias, y_vals)
        preds = [max(0.0, float(v)) for v in model.predict(x_no_bias)]
        use_sklearn = True
        model_name = "Scikit-learn Ridge Regression (Trend + Weekly Seasonality)"

        future_x_no_bias = []
        for k in range(1, horizon_days + 1):
            f_dt = end_dt + timedelta(days=k)
            feat = build_features(n - 1 + k, n, f_dt.weekday())
            future_x_no_bias.append(feat[1:])
        future_preds = [max(0.0, float(v)) for v in model.predict(future_x_no_bias)]
    except Exception:
        weights = fit_ridge_pure(x_rows, y_vals, alpha=1.5)
        preds = [max(0.0, dot(weights, r)) for r in x_rows]
        future_preds = []
        for k in range(1, horizon_days + 1):
            f_dt = end_dt + timedelta(days=k)
            feat = build_features(n - 1 + k, n, f_dt.weekday())
            future_preds.append(max(0.0, dot(weights, feat)))

    # Compute accuracy metrics
    y_mean = sum(y_vals) / n
    ss_tot = sum((y - y_mean) ** 2 for y in y_vals)
    ss_res = sum((y - yhat) ** 2 for y, yhat in zip(y_vals, preds))
    r2 = 1.0 - (ss_res / ss_tot) if ss_tot > 1e-9 else 0.0
    r2 = max(-1.0, min(1.0, r2))
    mae = sum(abs(y - yhat) for y, yhat in zip(y_vals, preds)) / n
    rmse = math.sqrt(ss_res / max(n - 2, 1))

    # Build last 30 days historical actual vs fitted
    hist_start = max(0, n - 30)
    historical_series = []
    for idx in range(hist_start, n):
        historical_series.append(
            {
                "date": calendar_dates[idx].strftime("%Y-%m-%d"),
                "actual": round(y_vals[idx], 2),
                "fitted": round(preds[idx], 2),
            }
        )

    forecast_points = []
    predicted_total = 0.0
    for k, yhat in enumerate(future_preds, start=1):
        f_dt = end_dt + timedelta(days=k)
        # Confidence interval widens gently with horizon
        margin = 1.28 * rmse * math.sqrt(1.0 + (k / max(horizon_days, 1)) * 0.25)
        pred_rounded = round(yhat, 2)
        lower = round(max(0.0, yhat - margin), 2)
        upper = round(yhat + margin, 2)
        predicted_total += pred_rounded
        forecast_points.append(
            {
                "date": f_dt.strftime("%Y-%m-%d"),
                "predicted": pred_rounded,
                "lowerBound": lower,
                "upperBound": upper,
            }
        )

    avg_daily_hist = sum(y_vals) / n
    avg_daily_pred = predicted_total / horizon_days
    trend_pct = (
        ((avg_daily_pred - avg_daily_hist) / avg_daily_hist) * 100.0
        if avg_daily_hist > 1e-6
        else 0.0
    )

    print(
        json.dumps(
            {
                "status": "ok",
                "usedSklearn": use_sklearn,
                "modelName": model_name,
                "horizonDays": horizon_days,
                "historicalDays": active_days,
                "calendarSpanDays": n,
                "r2Score": round(r2, 4),
                "mae": round(mae, 2),
                "avgDailyHistorical": round(avg_daily_hist, 2),
                "avgDailyPredicted": round(avg_daily_pred, 2),
                "projectedGrowthPct": round(trend_pct, 2),
                "predictedTotal": round(predicted_total, 2),
                "historicalSeries": historical_series,
                "forecastPoints": forecast_points,
            }
        )
    )


if __name__ == "__main__":
    main()
