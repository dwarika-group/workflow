# Drop search projection

Chainlists and Pipelines searches now run in SQL on the real tables, with the matching ids cached in Redis. The `SearchProjection` and `SearchDocument` snapshot tables are dropped.

`search_duration(minutes)` gives the same text as the app's duration format, such as `1 hour 30 minutes` or `2 days`, so durations can be searched in SQL.
