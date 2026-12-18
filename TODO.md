# wPokemon TODO

## Study Mode Cleanup (After 1-Month Study Completes)
- [ ] Replace the private forced-study build (`wpokemon-1.9.0-forced-study.vsix`) installed on local VS Code and `code-server` containers (`code-server-code-server-1-1`, `code-server-2`, `code-server-3`) with the normal opt-in public build (`wpokemon-1.9.0.vsix` or Marketplace release):
  ```bash
  code --install-extension wpokemon-1.9.0.vsix --force
  for c in code-server-code-server-1-1 code-server-2 code-server-3; do
    docker cp wpokemon-1.9.0.vsix "$c:/tmp/wpokemon-1.9.0.vsix"
    docker exec "$c" code-server --install-extension /tmp/wpokemon-1.9.0.vsix --force
    docker restart "$c"
  done
  ```
- [ ] Reset the `DEFAULT` row in Cloudflare D1 back to `'normal'` once the study concludes:
  ```bash
  cd worker && npx --yes wrangler@3.99.0 d1 execute wpokemon_team_db --remote \
    --command "UPDATE study_assignments SET study_mode='normal' WHERE participant_id='DEFAULT';" --yes
  ```
- [ ] Export the study dataset and generate the statistical report:
  ```bash
  cd worker && npx --yes wrangler@3.99.0 d1 execute wpokemon_team_db --remote \
    --command "SELECT * FROM study_daily_metrics;" --json > ../study_export.json
  cd .. && python3 scripts/analyze_study.py study_export.json --min-days 5
  ```
- [ ] Delete temporary `wpokemon-1.9.0-forced-study.vsix` and `wpokemon-1.8.3*.vsix` artifacts once no longer needed.
