"""Generate a realistic 60-day retail sales CSV dataset with 15 products."""

from datetime import datetime, timedelta
from pathlib import Path
import numpy as np
import pandas as pd


PRODUCTS = [
    # Critical stockout items (<= 5 days)
    {
        "product_id": "SKU-101",
        "product_name": "Organic Whole Milk 1L",
        "base_demand": 26.0,
        "trend": 0.08,
        "weekend_boost": 1.35,
        "price": 3.49,
        "current_stock": 82,
    },
    {
        "product_id": "SKU-102",
        "product_name": "Artisan Sourdough Loaf",
        "base_demand": 19.0,
        "trend": 0.05,
        "weekend_boost": 1.45,
        "price": 5.99,
        "current_stock": 54,
    },
    {
        "product_id": "SKU-103",
        "product_name": "Cold Brew Coffee 330ml",
        "base_demand": 22.0,
        "trend": 0.12,
        "weekend_boost": 1.25,
        "price": 4.29,
        "current_stock": 95,
    },
    {
        "product_id": "SKU-104",
        "product_name": "Free-Range Eggs (12 Pack)",
        "base_demand": 18.0,
        "trend": 0.03,
        "weekend_boost": 1.30,
        "price": 6.49,
        "current_stock": 70,
    },
    # Warning items (6 - 10 days)
    {
        "product_id": "SKU-105",
        "product_name": "Greek Yogurt Tub 500g",
        "base_demand": 14.0,
        "trend": 0.04,
        "weekend_boost": 1.20,
        "price": 4.99,
        "current_stock": 115,
    },
    {
        "product_id": "SKU-106",
        "product_name": "Hass Avocados (4 Pack)",
        "base_demand": 16.0,
        "trend": 0.02,
        "weekend_boost": 1.35,
        "price": 5.49,
        "current_stock": 135,
    },
    {
        "product_id": "SKU-107",
        "product_name": "Sparkling Mineral Water 6-Pack",
        "base_demand": 12.0,
        "trend": 0.06,
        "weekend_boost": 1.25,
        "price": 7.99,
        "current_stock": 108,
    },
    {
        "product_id": "SKU-108",
        "product_name": "Roasted Almonds 250g",
        "base_demand": 9.0,
        "trend": 0.01,
        "weekend_boost": 1.15,
        "price": 8.49,
        "current_stock": 78,
    },
    # Healthy items (14 - 35 days)
    {
        "product_id": "SKU-109",
        "product_name": "Extra Virgin Olive Oil 750ml",
        "base_demand": 7.5,
        "trend": 0.02,
        "weekend_boost": 1.18,
        "price": 14.99,
        "current_stock": 165,
    },
    {
        "product_id": "SKU-110",
        "product_name": "Basmati Rice 2kg Bag",
        "base_demand": 10.0,
        "trend": 0.01,
        "weekend_boost": 1.22,
        "price": 9.49,
        "current_stock": 210,
    },
    {
        "product_id": "SKU-111",
        "product_name": "Dark Chocolate Bar 70%",
        "base_demand": 13.0,
        "trend": 0.03,
        "weekend_boost": 1.30,
        "price": 3.99,
        "current_stock": 260,
    },
    {
        "product_id": "SKU-112",
        "product_name": "Whey Protein Vanilla 1kg",
        "base_demand": 5.5,
        "trend": 0.03,
        "weekend_boost": 1.10,
        "price": 34.99,
        "current_stock": 120,
    },
    # Overstock / Slow-moving items (high stock-to-sales ratio -> markdown candidates)
    {
        "product_id": "SKU-113",
        "product_name": "Truffle Infused Pasta Sauce",
        "base_demand": 1.6,
        "trend": -0.01,
        "weekend_boost": 1.10,
        "price": 11.99,
        "current_stock": 185,
    },
    {
        "product_id": "SKU-114",
        "product_name": "Matcha Ceremonial Tin 100g",
        "base_demand": 1.2,
        "trend": -0.008,
        "weekend_boost": 1.05,
        "price": 24.50,
        "current_stock": 52,
    },
    {
        "product_id": "SKU-115",
        "product_name": "Artisanal Cranberry Crackers",
        "base_demand": 2.1,
        "trend": -0.012,
        "weekend_boost": 1.15,
        "price": 6.75,
        "current_stock": 50,
    },
]


def generate_dataset(
    days: int = 60,
    seed: int = 42,
    demand_scale: float = 1.0,
    stock_scale: float = 1.0,
    profile: str = "flagship",
) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    end_date = datetime.now().date() - timedelta(days=1)
    start_date = end_date - timedelta(days=days - 1)

    # Give each store profile subtle per-SKU demand/stock personality
    sku_demand_mults = {}
    sku_stock_vals = {}
    for idx, prod in enumerate(PRODUCTS):
        jitter = 1.0 if profile == "flagship" else float(rng.uniform(0.78, 1.28))
        sku_demand_mults[prod["product_id"]] = demand_scale * jitter
        stock_jitter = 1.0 if profile == "flagship" else float(rng.uniform(0.75, 1.32))
        # Vary which SKUs are critical vs overstock in non-flagship stores
        if profile == "airport" and idx in (2, 5, 10):
            stock_jitter *= 0.55
        elif profile == "westside" and idx in (8, 9, 13):
            stock_jitter *= 1.45
        sku_stock_vals[prod["product_id"]] = max(
            8, int(round(prod["current_stock"] * stock_scale * stock_jitter))
        )

    rows = []
    for day_idx in range(days):
        current_date = start_date + timedelta(days=day_idx)
        is_weekend = current_date.weekday() >= 4  # Fri-Sun retail uplift

        for prod in PRODUCTS:
            d_mult = sku_demand_mults[prod["product_id"]]
            expected = (prod["base_demand"] * d_mult) + (prod["trend"] * d_mult) * day_idx
            if is_weekend:
                expected *= prod["weekend_boost"]

            # Add realistic Poisson/normal retail variance
            noise = rng.normal(loc=0.0, scale=max(0.7, expected * 0.14))
            units_sold = int(max(0, round(expected + noise)))

            rows.append(
                {
                    "date": current_date.isoformat(),
                    "product_id": prod["product_id"],
                    "product_name": prod["product_name"],
                    "units_sold": units_sold,
                    "price": prod["price"],
                    "current_stock": sku_stock_vals[prod["product_id"]],
                }
            )

    return pd.DataFrame(rows)


def main() -> None:
    output_dir = Path(__file__).resolve().parent / "data"
    output_dir.mkdir(parents=True, exist_ok=True)
    output_path = output_dir / "sample_retail_sales_60d.csv"

    df = generate_dataset(days=60, seed=42)
    df.to_csv(output_path, index=False)
    print(f"Generated {len(df)} rows across {df['product_id'].nunique()} products -> {output_path}")


if __name__ == "__main__":
    main()
