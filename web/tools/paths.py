"""web/tools 下所有 Python 脚本共用的路径常量。

脚本都放在 web/tools/（或 web/tools 的子目录），仓库根是 parents[2]，
不要再用 parent.parent（那会得到 web/）。
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent          # web/tools
WEB = HERE.parent                               # web/
ROOT = WEB.parent                               # 仓库根
DATA = ROOT / "data"
REFS = DATA / "refs"
DOCS = ROOT / "docs"
CAPACITOR = ROOT / "capacitor"
