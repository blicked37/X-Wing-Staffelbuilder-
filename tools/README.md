# Daten neu bauen
1. `git clone --depth 1 https://github.com/SogeMoge/xwing-data2-legacy /home/claude/legacy`
2. `git clone --depth 1 --filter=blob:limit=2m https://github.com/Raithos/xwing /home/claude/yasb`
3. In `/home/claude/build`: `python3 parse_yasb.py && python3 match.py && python3 build_data.py <repo>/data`
(YASB-Dateien werden nur als Text gelesen, nicht ausgeführt.)
