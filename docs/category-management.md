# Category management schema update

The admin category editor stores parent links, icon keys, and order in the `categories` table. Before deploying the category editor, apply the additive SQL migration to the target PostgreSQL database:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f src/db/migrations/0001_category_hierarchy.sql
```

Use the environment variable/connection mechanism already approved for your deployment; do not put database credentials in this command history or repository. The migration only adds nullable/defaulted metadata columns and backfills the built-in child-to-parent links. It does not delete or rewrite product data.

After applying it, deploy the app and verify `/dashboard` → **مدیریت دسته‌بندی‌ها**. Existing built-in categories remain protected from deletion. A custom category cannot be deleted while products or child categories still reference it.
