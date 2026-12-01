# Preview the site at http://localhost:1313 (rebuilds on save, Ctrl-C to stop).
# Use another theme without editing site.yml:  make run THEME=classic
run:
	./.venv/bin/python build.py --serve $(if $(THEME),--theme $(THEME))

.PHONY: run
