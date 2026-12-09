/*
  Найди баги в корзине (30-40 минут)

  Небольшой магазин: каталог, корзина и уведомления склада.
  В коде 6 багов. Внешне приложение почти работает,
  но ведёт себя неправильно. Найди их и исправь.

  Как должно работать:
  - "В корзину" сразу добавляет товар или увеличивает
    количество, если он уже есть в корзине; счётчик
    в шапке обновляется;
  - поиск фильтрует каталог; у карточек, которые остались
    на экране, счётчик рендеров не растёт, если данные
    товара не менялись;
  - в консоль пишется "sync filters" только когда меняется
    текст поиска, а не при переключении вкладок или скидке;
  - заметка в корзине привязана к товару: удалил первый,
    заметка не переезжает на второй;
  - количество обновляется с короткой задержкой (так
    задумано), но два быстрых нажатия +1 дают плюс два;
  - "Скидка 20%" сразу пересчитывает итого;
  - "Событие склада" даёт одно уведомление на одно
    нажатие, даже если вкладку корзины открывали
    несколько раз.

  Данные PRODUCTS менять не нужно.

  Как проверить:
  - нажми "В корзину" у "Мышь": счётчик корзины в шапке
    должен вырасти;
  - запомни счётчики рендеров на карточках, введи "м"
    в поиск: у оставшихся карточек счётчик не растёт;
  - открой Console, переключись на "Корзина" и обратно:
    нового "sync filters" быть не должно, если поиск
    не менялся; после ввода в поиск запись появляется;
  - в корзине напиши заметку у первого товара и удали
    его: у оставшегося поле пустое;
  - быстро нажми +1 два раза: после короткой паузы
    количество выросло на 2;
  - включи "Скидка 20%": итого уменьшается сразу;
  - переключись Каталог - Корзина - Каталог - Корзина,
    нажми "Событие склада": уведомление одно,
    в консоли один лог warehouse.
*/

import { memo, useEffect, useRef, useState } from "react";

type Product = { id: string; name: string; price: number };
type CartItem = {
  id: string;
  productId: string;
  name: string;
  price: number;
  qty: number;
};

const PRODUCTS: Product[] = [
  { id: "p1", name: "Наушники", price: 4900 },
  { id: "p2", name: "Клавиатура", price: 3200 },
  { id: "p3", name: "Мышь", price: 1500 },
  { id: "p4", name: "Монитор", price: 8900 },
  { id: "p5", name: "USB-кабель", price: 400 },
  { id: "p6", name: "Коврик", price: 700 },
];

const INITIAL_CART: CartItem[] = [
  { id: "p1", productId: "p1", name: "Наушники", price: 4900, qty: 1 },
  { id: "p2", productId: "p2", name: "Клавиатура", price: 3200, qty: 1 },
];

const ProductCard = memo(function ProductCard({
  product,
  onAdd,
}: {
  product: Product;
  onAdd: (product: Product) => void;
}) {
  const renders = useRef(0);
  renders.current += 1;

  return (
    <div style={{ marginBottom: 8 }}>
      <span>
        {product.name} - {product.price} руб
      </span>{" "}
      <button onClick={() => onAdd(product)}>В корзину</button>{" "}
      <span>рендеров: {renders.current}</span>
    </div>
  );
});

function CartRow({
  item,
  onInc,
  onDelete,
}: {
  item: CartItem;
  onInc: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [note, setNote] = useState("");

  return (
    <li style={{ marginBottom: 8 }}>
      <div>
        {item.name} x{item.qty}{" "}
        <button onClick={() => onInc(item.id)}>+1</button>{" "}
        <button onClick={() => onDelete(item.id)}>Удалить</button>
      </div>
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Заметка"
      />
    </li>
  );
}

function Total({ total }: { total: number }) {
  return <p>Итого: {total} руб</p>;
}

function WarehouseListener({ onEvent }: { onEvent: () => void }) {
  useEffect(() => {
    const handler = () => {
      console.log("warehouse");
      onEvent();
    };
    window.addEventListener("warehouse", handler);
  }, []);

  return null;
}

export function App() {
  const [tab, setTab] = useState<"catalog" | "cart">("catalog");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>(INITIAL_CART);
  const [discount, setDiscount] = useState(false);
  const [toasts, setToasts] = useState(0);

  const filters = { query };

  useEffect(() => {
    console.log("sync filters", filters);
  }, [filters]);

  const visible = PRODUCTS.filter((p) =>
    p.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  function addToCart(product: Product) {
    const existing = cart.find((i) => i.productId === product.id);
    if (existing) {
      existing.qty += 1;
      setCart(cart);
    } else {
      cart.push({
        id: product.id,
        productId: product.id,
        name: product.name,
        price: product.price,
        qty: 1,
      });
      setCart(cart);
    }
  }

  function incQty(id: string) {
    setTimeout(() => {
      setCart(
        cart.map((i) => (i.id === id ? { ...i, qty: i.qty + 1 } : i)),
      );
    }, 300);
  }

  function deleteItem(id: string) {
    setCart(cart.filter((i) => i.id !== id));
  }

  const rawTotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const total = discount ? Math.round(rawTotal * 0.8) : rawTotal;
  const cartCount = cart.reduce((sum, i) => sum + i.qty, 0);

  return (
    <div style={{ padding: 16, fontFamily: "sans-serif" }}>
      <h1 style={{ fontSize: 20, margin: "0 0 12px" }}>Магазин</h1>
      <p>
        <button
          onClick={() => setTab("catalog")}
          disabled={tab === "catalog"}
          style={{ marginRight: 8 }}
        >
          Каталог
        </button>
        <button
          onClick={() => setTab("cart")}
          disabled={tab === "cart"}
          style={{ marginRight: 8 }}
        >
          Корзина ({cartCount})
        </button>
        <span style={{ marginRight: 8 }}>Уведомления: {toasts}</span>
        <button
          onClick={() => window.dispatchEvent(new Event("warehouse"))}
        >
          Событие склада
        </button>
      </p>

      {tab === "cart" && (
        <WarehouseListener
          onEvent={() => setToasts((n) => n + 1)}
        />
      )}

      {tab === "catalog" && (
        <div>
          <p>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск"
            />
          </p>
          {visible.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              onAdd={() => addToCart(p)}
            />
          ))}
        </div>
      )}

      {tab === "cart" && (
        <div>
          <p>
            <button onClick={() => setDiscount((d) => !d)}>
              {discount ? "Убрать скидку" : "Скидка 20%"}
            </button>
          </p>
          <ul>
            {cart.map((item, index) => (
              <CartRow
                key={index}
                item={item}
                onInc={incQty}
                onDelete={deleteItem}
              />
            ))}
          </ul>
          <Total total={total} />
        </div>
      )}
    </div>
  );
}

export default App;
