# Mosaic SmartCare — Database Schema

PostgreSQL (via Supabase) schema migrations reside in `supabase/migrations/`.

## Planned Tables (Phase 2)

1. `profiles`
2. `brands`
3. `products`
4. `product_ingredients`
5. `product_information_sources`
6. `user_preferences`
7. `user_brands`
8. `user_products`
9. `routines`
10. `routine_items`
11. `routine_logs`
12. `streaks`
13. `progress_photos`
14. `reminders`
15. `conversations`
16. `messages`
17. `scans`
18. `achievements`
19. `user_achievements`
20. `notification_logs`

All user-owned tables enforce Supabase Row Level Security (`auth.uid() = user_id`). Public brand and product catalogue tables enforce read-only public access policies.
