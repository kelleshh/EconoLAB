import csv
from io import StringIO
from math import isfinite

from econolab.application.tables import MAX_ROWS, Cell, Table, validate_header
from econolab.domain.regression import RegressionError


def parse_cell(text: str, decimal: str) -> Cell:
    text = text.strip()
    if text == "":
        return None
    number = text
    if decimal == ",":
        if "." in text:
            return text
        number = text.replace(",", ".")
    try:
        value = float(number)
    except ValueError:
        return text
    return value if isfinite(value) else text


class DelimitedCsvReader:
    def read(self, raw: bytes, delimiter: str, decimal: str) -> Table:
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise RegressionError("Сохраните файл в кодировке UTF-8.") from exc
        if "\x00" in text:
            raise RegressionError(
                "В файле есть нулевые байты. Выберите текстовый CSV в UTF-8."
            )
        reader = csv.reader(
            StringIO(text, newline=""), delimiter=delimiter, strict=True
        )
        try:
            columns = [name.strip() for name in next(reader, [])]
            if delimiter == decimal:
                raise RegressionError(
                    "Выберите разные разделители столбцов и дробной части."
                )
            validate_header(columns)
            rows = []
            for row in reader:
                if not row:
                    continue
                if len(rows) >= MAX_ROWS:
                    raise RegressionError(
                        f"Можно загрузить до {MAX_ROWS} строк данных."
                    )
                if len(row) != len(columns):
                    raise RegressionError(
                        f"Проверьте разделитель и число полей в строке CSV {reader.line_num}."
                    )
                rows.append([parse_cell(cell, decimal) for cell in row])
        except csv.Error as exc:
            raise RegressionError(
                f"Ошибка формата CSV в строке {reader.line_num}. Проверьте кавычки и длину поля."
            ) from exc
        return Table(columns, rows)
