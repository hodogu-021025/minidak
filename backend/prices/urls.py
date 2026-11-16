from django.urls import path

from . import views

urlpatterns = [
    path('items/', views.ItemListView.as_view(), name='item-list'),
    path('districts/', views.DistrictListView.as_view(), name='district-list'),
    path('prices/', views.PriceListView.as_view(), name='price-list'),
    path('hospitals/<int:pk>/', views.HospitalDetailView.as_view(), name='hospital-detail'),
    path('events/', views.EventCreateView.as_view(), name='event-create'),
]
