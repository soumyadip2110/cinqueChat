import React from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";

import App from "./App";
import store from "./app/store";
import setupAxiosInterceptors from "./api/axiosInterceptor";

import "./index.css";

// Register interceptors before rendering the application.
setupAxiosInterceptors(store);

createRoot(document.getElementById("root")).render(
	<React.StrictMode>
		<Provider store={store}>
			<App />
		</Provider>
	</React.StrictMode>
);