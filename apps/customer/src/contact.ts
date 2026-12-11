/** Public business details, shown on the Help, Contact and policy pages. */
export const BUSINESS = {
  name: "BitBasket",
  site: "getbitbasket.com",
  phone: "9523923067",
  whatsapp: "8864068938",
  email: "001roshanjha@gmail.com",
  address: "BIT Mesra, Ranchi, Jharkhand, India",
  hours: "9 am – 11 pm, every day",
};

/** "9523923067" → "+91 95239 23067" */
export const showPhone = (n: string) => `+91 ${n.slice(0, 5)} ${n.slice(5)}`;
export const telLink = (n: string) => `tel:+91${n}`;
export const whatsappLink = (text = "Hi BitBasket, I need help with my order") => `https://wa.me/91${BUSINESS.whatsapp}?text=${encodeURIComponent(text)}`;
